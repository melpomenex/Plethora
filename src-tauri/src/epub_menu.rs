//! Linux WebKit does not dispatch page events in EPUB's script-disabled iframe.
//! Forward native selection context-menu requests without relaxing its sandbox.
use std::{collections::HashMap, sync::Mutex};

#[derive(Clone, Copy, serde::Deserialize)]
pub(crate) struct ReaderRect {
    left: f64,
    top: f64,
    right: f64,
    bottom: f64,
}

impl ReaderRect {
    fn valid(self) -> bool {
        [self.left, self.top, self.right, self.bottom]
            .into_iter()
            .all(|v| v.is_finite() && (0.0..=32768.0).contains(&v))
            && self.right > self.left
            && self.bottom > self.top
    }

    #[cfg(target_os = "linux")]
    fn contains(self, x: f64, y: f64) -> bool {
        x >= self.left && x < self.right && y >= self.top && y < self.bottom
    }
}

#[derive(Default)]
pub(crate) struct EpubMenuState(Mutex<HashMap<u32, ReaderRect>>);

#[tauri::command]
pub(crate) fn set_epub_menu_region(
    window: tauri::WebviewWindow,
    state: tauri::State<'_, EpubMenuState>,
    owner: u32,
    rect: Option<ReaderRect>,
) {
    if window.label() != "main" {
        return;
    }
    if let Ok(mut regions) = state.0.lock() {
        if let Some(rect) = rect.filter(|rect| rect.valid()) {
            if regions.len() < 32 || regions.contains_key(&owner) {
                regions.insert(owner, rect);
            }
        } else {
            regions.remove(&owner);
        }
    }
}

#[cfg(target_os = "linux")]
pub(crate) fn attach(window: &tauri::WebviewWindow) {
    use gtk::{
        gdk::{keys::constants, ModifierType},
        glib::Propagation,
        prelude::WidgetExt,
    };
    use std::{cell::Cell, cell::RefCell, collections::HashSet, rc::Rc, time::Instant};
    use tauri::Manager;
    use webkit2gtk::{HitTestResultExt, WebViewExt};

    let app = window.app_handle().clone();
    let _ = window.with_webview(move |webview| {
        let view = webview.inner();
        // A top-level reload invalidates all registered reader regions.
        let app_for_load = app.clone();
        view.connect_load_changed(move |_, phase| {
            if phase == webkit2gtk::LoadEvent::Started {
                if let Ok(mut regions) = app_for_load.state::<EpubMenuState>().0.lock() {
                    regions.clear();
                }
            }
        });
        let keys_down = Rc::new(RefCell::new(HashSet::new()));
        let keys_for_release = Rc::clone(&keys_down);
        view.connect_key_release_event(move |_, event| {
            keys_for_release.borrow_mut().remove(&event.hardware_keycode());
            Propagation::Proceed
        });
        let keys_for_blur = Rc::clone(&keys_down);
        view.connect_focus_out_event(move |_, _| {
            keys_for_blur.borrow_mut().clear();
            Propagation::Proceed
        });
        let app_for_key = app.clone();
        view.connect_key_press_event(move |view, event| {
            let digit = match event.keyval() {
                constants::_1 => 1, constants::_2 => 2, constants::_3 => 3,
                constants::_4 => 4, constants::_5 => 5,
                _ => return Propagation::Proceed,
            };
            let mods = event.state();
            if !mods.contains(ModifierType::MOD1_MASK)
                || mods.intersects(ModifierType::SHIFT_MASK | ModifierType::CONTROL_MASK |
                    ModifierType::SUPER_MASK | ModifierType::META_MASK | ModifierType::MOD5_MASK)
                || !app_for_key.state::<EpubMenuState>().0.lock().is_ok_and(|r| !r.is_empty())
                || !keys_down.borrow_mut().insert(event.hardware_keycode())
            {
                return Propagation::Proceed;
            }
            // Forward only the five default reading chords, never arbitrary keys.
            // The app checks focus in the active EPUB and uses the ordinary
            // shortcut handler. Other fields retain WebKit's own key delivery.
            let script = format!("window.dispatchEvent(new CustomEvent('plethora:native-epub-reading-key',{{detail:{digit}}}))");
            view.run_javascript(&script, None::<&webkit2gtk::gio::Cancellable>, |_| {});
            Propagation::Proceed
        });
        let app_for_motion = app.clone();
        let last_motion = Rc::new(Cell::new((0.0_f64, 0.0_f64, Instant::now(), false)));
        view.connect_motion_notify_event(move |view, event| {
            let (raw_x, raw_y) = event.position();
            let zoom = view.zoom_level();
            if !zoom.is_finite() || zoom <= 0.0 {
                return Propagation::Proceed;
            }
            let (x, y) = (raw_x / zoom, raw_y / zoom);
            if !x.is_finite() || !y.is_finite() {
                return Propagation::Proceed;
            }
            let (prev_x, prev_y, prev_at, was_inside) = last_motion.get();
            let inside = app_for_motion
                .state::<EpubMenuState>()
                .0
                .lock()
                .is_ok_and(|regions| regions.values().any(|r| r.contains(x, y)));
            // Avoid waking JS when moving outside any registered reader region.
            if !inside && !was_inside {
                return Propagation::Proceed;
            }
            let moved = (x - prev_x).hypot(y - prev_y) >= 3.0;
            let elapsed_ms = prev_at.elapsed().as_millis();
            if inside == was_inside && (!moved || elapsed_ms < 50) {
                return Propagation::Proceed;
            }
            last_motion.set((x, y, Instant::now(), inside));
            let script = format!(
                "window.dispatchEvent(new CustomEvent('plethora:native-reader-pointer-move',{{detail:{{x:{x},y:{y},inside:{inside}}}}}))"
            );
            view.run_javascript(&script, None::<&webkit2gtk::gio::Cancellable>, |_| {});
            Propagation::Proceed
        });
        view.connect_context_menu(move |view, _, event, hit| {
            if event.button() != Some(3) || !hit.context_is_selection() || hit.context_is_editable()
                || hit.context_is_image() || hit.context_is_media()
            {
                return false;
            }
            let Some((x, y)) = event.coords() else { return false; };
            let zoom = view.zoom_level();
            if !zoom.is_finite() || zoom <= 0.0 { return false; }
            let (x, y) = (x / zoom, y / zoom);
            if !x.is_finite() || !y.is_finite() { return false; }
            let covered = app.state::<EpubMenuState>().0.lock().is_ok_and(|regions| {
                regions.values().any(|r| r.contains(x, y))
            });
            if !covered { return false; }
            // Only the pointer coordinates cross into the trusted top-level app;
            // the EPUB never runs scripts and no book contents enter this bridge.
            let script = format!(
                "window.dispatchEvent(new CustomEvent('plethora:native-epub-menu',{{detail:{{x:{x},y:{y}}}}}))"
            );
            view.run_javascript(&script, None::<&webkit2gtk::gio::Cancellable>, |_| {});
            true
        });
    });
}

#[cfg(all(test, target_os = "linux"))]
mod tests {
    use super::*;
    #[test]
    fn only_valid_current_viewport_points_match() {
        let region = ReaderRect {
            left: 4.0,
            top: 10.0,
            right: 500.0,
            bottom: 500.0,
        };
        assert!(region.valid());
        assert!(region.contains(4.0, 10.0));
        assert!(!region.contains(500.0, 10.0));
        assert!(!region.contains(4.0, 500.0));
        assert!(!ReaderRect {
            top: f64::NAN,
            ..region
        }
        .valid());
        assert!(!ReaderRect {
            right: 3.0,
            ..region
        }
        .valid());
    }
}
