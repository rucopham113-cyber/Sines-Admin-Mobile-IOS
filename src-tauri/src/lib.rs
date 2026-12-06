use serde::Serialize;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Serialize)]
pub struct LocalBinaryHashes {
    pub launcher_sha256: Option<String>,
    pub launcher_path: Option<String>,
    pub dll_sha256: Option<String>,
    pub dll_path: Option<String>,
    pub sinescloud_sha256: Option<String>,
    pub sinescloud_path: Option<String>,
}

#[cfg(windows)]
fn sha256_file_hex(path: &Path) -> Result<String, String> {
    use std::ffi::c_void;
    use std::io::Read;

    #[link(name = "bcrypt")]
    unsafe extern "system" {
        fn BCryptOpenAlgorithmProvider(
            phAlgorithm: *mut *mut c_void,
            pszAlgId: *const u16,
            pszImplementation: *const u16,
            dwFlags: u32,
        ) -> i32;
        fn BCryptCloseAlgorithmProvider(hAlgorithm: *mut c_void, dwFlags: u32) -> i32;
        fn BCryptCreateHash(
            hAlgorithm: *mut c_void,
            phHash: *mut *mut c_void,
            pbHashObject: *mut u8,
            cbHashObject: u32,
            pbSecret: *const u8,
            cbSecret: u32,
            dwFlags: u32,
        ) -> i32;
        fn BCryptHashData(
            hHash: *mut c_void,
            pbInput: *const u8,
            cbInput: u32,
            dwFlags: u32,
        ) -> i32;
        fn BCryptFinishHash(
            hHash: *mut c_void,
            pbOutput: *mut u8,
            cbOutput: u32,
            dwFlags: u32,
        ) -> i32;
        fn BCryptDestroyHash(hHash: *mut c_void) -> i32;
    }

    let mut file = std::fs::File::open(path).map_err(|e| e.to_string())?;
    let alg_name: Vec<u16> = "SHA256\0".encode_utf16().collect();
    let mut alg: *mut c_void = std::ptr::null_mut();
    let mut hash: *mut c_void = std::ptr::null_mut();

    unsafe {
        if BCryptOpenAlgorithmProvider(&mut alg, alg_name.as_ptr(), std::ptr::null(), 0) != 0 {
            return Err("BCryptOpenAlgorithmProvider failed".to_string());
        }
        let status = BCryptCreateHash(
            alg,
            &mut hash,
            std::ptr::null_mut(),
            0,
            std::ptr::null(),
            0,
            0,
        );
        if status != 0 {
            BCryptCloseAlgorithmProvider(alg, 0);
            return Err("BCryptCreateHash failed".to_string());
        }

        let mut buf = [0u8; 65536];
        loop {
            let n = match file.read(&mut buf) {
                Ok(n) => n,
                Err(e) => {
                    BCryptDestroyHash(hash);
                    BCryptCloseAlgorithmProvider(alg, 0);
                    return Err(e.to_string());
                }
            };
            if n == 0 {
                break;
            }
            if BCryptHashData(hash, buf.as_ptr(), n as u32, 0) != 0 {
                BCryptDestroyHash(hash);
                BCryptCloseAlgorithmProvider(alg, 0);
                return Err("BCryptHashData failed".to_string());
            }
        }

        let mut digest = [0u8; 32];
        let finish = BCryptFinishHash(hash, digest.as_mut_ptr(), digest.len() as u32, 0);
        BCryptDestroyHash(hash);
        BCryptCloseAlgorithmProvider(alg, 0);
        if finish != 0 {
            return Err("BCryptFinishHash failed".to_string());
        }
        Ok(digest.iter().map(|b| format!("{:02x}", b)).collect())
    }
}

#[cfg(not(windows))]
fn sha256_file_hex(_path: &Path) -> Result<String, String> {
    Err("Unsupported platform".to_string())
}

fn first_existing(candidates: Vec<PathBuf>) -> Option<PathBuf> {
    candidates.into_iter().find(|p| p.is_file())
}

#[tauri::command]
fn get_local_binary_hashes() -> Result<LocalBinaryHashes, String> {
    let mut roots = Vec::new();
    if let Ok(local_app_data) = std::env::var("LOCALAPPDATA") {
        let installed = PathBuf::from(local_app_data).join("Sines Launcher");
        if installed.is_dir() {
            roots.push(installed);
        }
    }
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            roots.push(dir.to_path_buf());
            for ancestor in dir.ancestors().take(5) {
                roots.push(ancestor.join("Launcher"));
                roots.push(ancestor.join("Hash Tool"));
            }
        }
    }
    if let Ok(cwd) = std::env::current_dir() {
        roots.push(cwd.clone());
        if let Some(parent) = cwd.parent() {
            roots.push(parent.join("Launcher"));
            roots.push(parent.join("Hash Tool"));
        }
    }

    let launcher_candidates = roots
        .iter()
        .flat_map(|r| {
            [
                r.join("Sines.exe"),
                r.join("src-tauri").join("target").join("release").join("Sines.exe"),
            ]
        })
        .collect();
    let dll_candidates = roots
        .iter()
        .flat_map(|r| [r.join("Dll").join("SinesManager.dll"), r.join("SinesManager.dll")])
        .collect();
    let cloud_candidates = roots
        .iter()
        .flat_map(|r| [r.join("Dll").join("sinescloud.dll"), r.join("sinescloud.dll")])
        .collect();

    let launcher_p = first_existing(launcher_candidates);
    let dll_p = first_existing(dll_candidates);
    let cloud_p = first_existing(cloud_candidates);

    Ok(LocalBinaryHashes {
        launcher_sha256: launcher_p.as_deref().and_then(|p| sha256_file_hex(p).ok()),
        launcher_path: launcher_p.map(|p| p.to_string_lossy().to_string()),
        dll_sha256: dll_p.as_deref().and_then(|p| sha256_file_hex(p).ok()),
        dll_path: dll_p.map(|p| p.to_string_lossy().to_string()),
        sinescloud_sha256: cloud_p.as_deref().and_then(|p| sha256_file_hex(p).ok()),
        sinescloud_path: cloud_p.map(|p| p.to_string_lossy().to_string()),
    })
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![get_local_binary_hashes])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
