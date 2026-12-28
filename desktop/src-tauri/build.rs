fn native_host() {
    let target = std::env::var("TARGET").unwrap();
    let suffix = if target.contains("windows") {
        ".exe"
    } else {
        ""
    };
    let path = std::path::PathBuf::from(format!("binaries/nedra-native-host-{target}{suffix}"));
    const STAND_IN: &[u8] = b"#!/bin/sh\nexit 3\n";
    println!("cargo:rerun-if-changed={}", path.display());
    let release = std::env::var("PROFILE").as_deref() == Ok("release");
    match std::fs::read(&path) {
        Ok(content) if content == STAND_IN && release => panic!(
            "{} is a stand-in: run `node build-native-host.mjs` in desktop/ first",
            path.display()
        ),
        Ok(_) => return,
        Err(_) if release => panic!(
            "{} is missing: run `node build-native-host.mjs` in desktop/ first",
            path.display()
        ),
        Err(_) => {}
    }
    std::fs::create_dir_all("binaries").unwrap();
    std::fs::write(&path, STAND_IN).unwrap();
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o755)).unwrap();
    }
}

fn main() {
    native_host();
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("macos") {
        cc::Build::new()
            .file("native/macos.m")
            .flag("-fobjc-arc")
            .flag("-fblocks")
            .compile("nedra_native");
        println!("cargo:rustc-link-lib=framework=AppKit");
        println!("cargo:rerun-if-changed=native/macos.m");
    }
    let commands = vec![
        "core_request",
        "core_cancel",
        "core_status",
        "core_restart",
        "vault_lock",
        "menu_state",
        "clipboard_write",
        "clipboard_clear",
        "choose_backup",
        "backup_export",
        "backup_import",
        "save_file",
        "open_external",
        "update_check",
        "update_install",
        "update_cancel",
        "extension_status",
        "extension_set_enabled",
        "extension_unpair",
        "extension_pairing_answer",
        "server_choice",
        "server_connect",
        "server_local",
        "server_disconnect",
        "server_forget",
    ];
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(
        tauri_build::AppManifest::new().commands(Box::leak(commands.into_boxed_slice())),
    ))
    .expect("failed to run tauri-build");
}
