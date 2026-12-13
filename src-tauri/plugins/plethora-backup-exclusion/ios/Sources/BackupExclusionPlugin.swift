import Foundation
import Tauri

private struct ExcludeDirArgs: Decodable {
  let path: String
}

public class BackupExclusionPlugin: Plugin {
  @objc public func excludeHealthDirFromBackup(_ invoke: Invoke) throws {
    let args = try invoke.parseArgs(ExcludeDirArgs.self)
    var url = URL(fileURLWithPath: args.path, isDirectory: true)
    var values = URLResourceValues()
    values.isExcludedFromBackup = true
    do {
      try url.setResourceValues(values)
      url.removeAllCachedResourceValues()
      let stored = try url.resourceValues(forKeys: [.isExcludedFromBackupKey])
      invoke.resolve(stored.isExcludedFromBackup == true)
    } catch {
      invoke.reject("Backup exclusion failed")
    }
  }
}

@_cdecl("init_plugin_plethora_backup_exclusion")
func initPlugin() -> Plugin {
  return BackupExclusionPlugin()
}
