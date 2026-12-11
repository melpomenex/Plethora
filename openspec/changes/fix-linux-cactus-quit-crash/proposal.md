## Why
On Linux a normal Plethora quit can crash after application shutdown. The local Mirage status probe unloads Cactus, but its native process-exit callbacks may still be registered.

## What Changes
- Keep the Linux Cactus shared library mapped for the process lifetime while releasing individual probe handles.
- Preserve normal Tauri shutdown and Mirage status/model-loading behavior.

## Impact
- Affected capability: Linux desktop shutdown
- Affected code: Cactus dynamic loading and Mirage vision status
