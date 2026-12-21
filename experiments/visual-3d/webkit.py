"""WebKitGTK smoke under xvfb-run, ephemeral browser data only."""
import gi, sys
gi.require_version("WebKit2","4.1")
gi.require_version("Gtk","3.0")
from gi.repository import WebKit2, Gtk, GLib
print("WebKitGTK",WebKit2.get_major_version(),WebKit2.get_minor_version(),WebKit2.get_micro_version())
window=Gtk.Window()
window.set_default_size(1360,900)
context=WebKit2.WebContext.new_ephemeral()
web=WebKit2.WebView.new_with_context(context)
window.add(web)
window.show_all()
state={"ok":False}
web.get_settings().set_enable_webgl(True)
def finish(view,res,*_):
    result=view.evaluate_javascript_finish(res).to_string()
    print(result)
    state["ok"]=result.startswith("PASS")
    Gtk.main_quit()
def run(js,callback):
    web.evaluate_javascript(js,-1,None,None,None,callback,None)
def check():
    run("""(() => {
      let canvas=document.querySelector("canvas")
      let result=canvas?.getContext('webgl2')?'WebGL2':document.querySelector('.fallback')?'fallback':'missing'
      let valid=document.querySelector('h1')?.innerText==='Cross product' && document.querySelector('.values')?.innerText.includes('2.7')
      return (valid&&result!=='missing'?'PASS ':'FAIL ')+result+' '+(document.querySelector('.values')?.innerText||document.body.innerText.slice(0,100))
    })()""",finish)
    return False
def edit():
    run("""(() => {
      const q=document.querySelector('input[type=range][id=angle]')
      if(q){Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(q,90);q.dispatchEvent(new Event('input',{bubbles:true}))}
      return true
    })()""",None)
    GLib.timeout_add(1800,check)
    return False
web.load_uri("http://127.0.0.1:5273/")
GLib.timeout_add(9000,edit)
GLib.timeout_add(20000,Gtk.main_quit)
Gtk.main()
sys.exit(0 if state["ok"] else 1)
