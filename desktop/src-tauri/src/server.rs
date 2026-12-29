use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{
    fs,
    path::PathBuf,
    sync::{
        atomic::{AtomicBool, AtomicU64, Ordering},
        Mutex,
    },
    time::{Duration, Instant},
};
use tauri::{Emitter, Manager, WebviewUrl, WebviewWindowBuilder};
use url::{Origin, Url};

#[derive(Default)]
pub struct ServerRuntime {
    generation: AtomicU64,
    opening: AtomicBool,
    exiting: AtomicBool,
    finalize: Mutex<()>,
}

impl ServerRuntime {
    fn begin(&self) -> u64 {
        self.opening.store(true, Ordering::SeqCst);
        self.generation.fetch_add(1, Ordering::SeqCst) + 1
    }

    fn cancel(&self) -> bool {
        self.generation.fetch_add(1, Ordering::SeqCst);
        self.opening.swap(false, Ordering::SeqCst)
    }

    fn is_current(&self, generation: u64) -> bool {
        self.generation.load(Ordering::SeqCst) == generation
    }

    fn finish(&self, generation: u64) -> bool {
        if self.is_current(generation) {
            self.opening.store(false, Ordering::SeqCst);
            true
        } else {
            false
        }
    }

    fn mark_exiting(&self) {
        self.exiting.store(true, Ordering::SeqCst);
        self.cancel();
    }

    fn is_exiting(&self) -> bool {
        self.exiting.load(Ordering::SeqCst)
    }
}

#[derive(Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ServerChoice {
    pub origin: Option<String>,
    #[serde(default)]
    pub selected: bool,
    #[serde(default)]
    pub device_id: Option<String>,
    // Kept while the local vault is selected, so the server can still be forgotten.
    #[serde(default)]
    pub previous_origin: Option<String>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct ServerStatus {
    state: &'static str,
    #[serde(skip_serializing_if = "Option::is_none")]
    origin: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    error: Option<String>,
    // Match code shown while the browser approval is pending.
    #[serde(skip_serializing_if = "Option::is_none")]
    code: Option<String>,
    // False when no credential store kept the grant: the next launch asks for approval again.
    #[serde(skip_serializing_if = "Option::is_none")]
    remembered: Option<bool>,
}

#[derive(Deserialize)]
struct ConnectionStart {
    request: String,
    secret: String,
    code: String,
    verification_url: String,
    expires_in_ms: u64,
}

#[derive(Deserialize)]
struct ConnectionPoll {
    state: String,
    connection_id: Option<String>,
    grant: Option<String>,
}

#[derive(Deserialize)]
struct TicketResponse {
    ticket: String,
    grant: String,
}

// The grant lives in the OS credential store as `connection_id:grant`.
struct Grant {
    connection_id: String,
    secret: String,
}

const KEYRING_SERVICE: &str = "nedra-desktop";
const REVOKED: &str = "Desktop access was revoked";
// The frontend maps this token to the "server address changed" message.
const ADDRESS_CHANGED: &str = "address_changed";
// Locks the server window's vault session before the window goes away.
const LOCK_SERVER_SESSION: &str = "fetch('/api/master_password/lock',{method:'POST',keepalive:true,headers:{'x-nedra-session':sessionStorage.getItem('nedraSession')??''}}).catch(()=>{})";
const LOCK_GRACE: Duration = Duration::from_millis(500);

fn emit_status(
    app: &tauri::AppHandle,
    state: &'static str,
    origin: Option<&Url>,
    error: Option<&str>,
) {
    emit(app, state, origin, error, None, None);
}

fn emit(
    app: &tauri::AppHandle,
    state: &'static str,
    origin: Option<&Url>,
    error: Option<&str>,
    code: Option<&str>,
    remembered: Option<bool>,
) {
    let _ = app.emit_to(
        "main",
        "server-status",
        ServerStatus {
            state,
            origin: origin.map(ToString::to_string),
            error: error.map(ToOwned::to_owned),
            code: code.map(ToOwned::to_owned),
            remembered,
        },
    );
}

fn path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_local_data_dir()
        .map(|dir| {
            dir.join(if cfg!(debug_assertions) {
                "development/server-choice.json"
            } else {
                "server-choice.json"
            })
        })
        .map_err(|_| "Application data directory unavailable".into())
}

fn origin(input: &str) -> Result<Url, String> {
    if input.chars().any(char::is_control) {
        return Err("Enter a valid HTTPS server address".into());
    }
    let url = Url::parse(input.trim()).map_err(|_| "Enter a valid HTTPS server address")?;
    if url.scheme() != "https"
        || url.host_str().is_none()
        || !url.username().is_empty()
        || url.password().is_some()
        || url.query().is_some()
        || url.fragment().is_some()
        || url.path() != "/"
    {
        return Err("Enter an HTTPS origin without a path, credentials or parameters".into());
    }
    Ok(url)
}

fn load(app: &tauri::AppHandle) -> Result<ServerChoice, String> {
    let file = path(app)?;
    let bytes = match fs::read(&file) {
        Ok(bytes) => bytes,
        Err(error)
            if cfg!(windows)
                && error.kind() == std::io::ErrorKind::NotFound
                && file.with_extension("bak").exists() =>
        {
            fs::read(file.with_extension("bak")).map_err(|_| "Could not read the server choice")?
        }
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
            return Ok(ServerChoice {
                origin: None,
                selected: false,
                device_id: None,
                previous_origin: None,
            });
        }
        Err(_) => return Err("Could not read the server choice".into()),
    };
    let choice: ServerChoice = serde_json::from_slice(&bytes)
        .map_err(|_| "The saved server choice is invalid; it was not changed")?;
    for value in [&choice.origin, &choice.previous_origin]
        .into_iter()
        .flatten()
    {
        if origin(value)?.as_str() != value {
            return Err("The saved server address is invalid".into());
        }
    }
    Ok(choice)
}

fn save(app: &tauri::AppHandle, choice: &ServerChoice) -> Result<(), String> {
    let file = path(app)?;
    let parent = file
        .parent()
        .ok_or("Application data directory unavailable")?;
    fs::create_dir_all(parent).map_err(|_| "Could not save the server choice")?;
    let temporary = file.with_extension("new");
    fs::write(
        &temporary,
        serde_json::to_vec(choice).map_err(|_| "Could not save the server choice")?,
    )
    .map_err(|_| "Could not save the server choice")?;
    // Windows rename cannot replace the destination; preserve the previous choice on interruption.
    if cfg!(windows) && file.exists() {
        let backup = file.with_extension("bak");
        if backup.exists() {
            fs::remove_file(&backup).map_err(|_| "Could not save the server choice")?;
        }
        fs::rename(&file, &backup).map_err(|_| "Could not save the server choice")?;
        if fs::rename(&temporary, &file).is_err() {
            let _ = fs::rename(&backup, &file);
            return Err("Could not save the server choice".into());
        }
        let _ = fs::remove_file(backup);
        return Ok(());
    }
    fs::rename(temporary, file).map_err(|_| "Could not save the server choice".into())
}

fn allowed_navigation(expected: &Origin, url: &Url) -> bool {
    url.origin() == *expected && url.username().is_empty() && url.password().is_none()
}

impl ServerChoice {
    fn known_origin(&self) -> Option<&str> {
        self.origin.as_deref().or(self.previous_origin.as_deref())
    }
}

fn connected_choice(target: &Url, device_id: String) -> ServerChoice {
    ServerChoice {
        origin: Some(target.to_string()),
        selected: true,
        device_id: Some(device_id),
        previous_origin: None,
    }
}

fn local_choice(saved: Option<ServerChoice>) -> ServerChoice {
    ServerChoice {
        origin: None,
        selected: true,
        previous_origin: saved
            .as_ref()
            .and_then(|saved| saved.known_origin().map(str::to_string)),
        device_id: saved.and_then(|saved| saved.device_id),
    }
}

fn random_secret() -> String {
    let mut bytes = uuid::Uuid::new_v4().as_bytes().to_vec();
    bytes.extend_from_slice(uuid::Uuid::new_v4().as_bytes());
    URL_SAFE_NO_PAD.encode(bytes)
}

fn challenge(verifier: &str) -> String {
    URL_SAFE_NO_PAD.encode(Sha256::digest(verifier.as_bytes()))
}

#[cfg(any(windows, test))]
fn webview_version_at_least(version: &str, minimum: &[u64]) -> bool {
    let mut parts = version
        .split('.')
        .map(|part| part.parse::<u64>())
        .collect::<Result<Vec<_>, _>>()
        .unwrap_or_default();
    if parts.is_empty() {
        return false;
    }
    parts.resize(minimum.len(), 0);
    parts.as_slice() >= minimum
}

#[cfg(windows)]
fn ensure_private_session_support() -> Result<(), String> {
    let version = tauri::webview_version()
        .map_err(|_| "The installed WebView2 runtime version is unavailable")?;
    if webview_version_at_least(&version, &[101, 0, 1210, 39]) {
        Ok(())
    } else {
        Err("Update Microsoft Edge WebView2 before connecting to a server".into())
    }
}

#[cfg(not(windows))]
fn ensure_private_session_support() -> Result<(), String> {
    Ok(())
}

fn client() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .timeout(Duration::from_secs(12))
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(|_| "Could not initialize the server connection".into())
}

fn device_name() -> String {
    let host = ["COMPUTERNAME", "HOSTNAME"]
        .iter()
        .find_map(|key| std::env::var(key).ok())
        .map(|value| value.trim().chars().take(64).collect::<String>())
        .filter(|value| !value.is_empty());
    host.unwrap_or_else(|| "Nedra Desktop".into())
}

fn token(value: String) -> Result<String, String> {
    if value.len() == 43
        && value
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || byte == b'_' || byte == b'-')
    {
        Ok(value)
    } else {
        Err("The server returned an invalid Desktop connection".into())
    }
}

async fn blocking<T: Send + 'static>(work: impl FnOnce() -> T + Send + 'static) -> Option<T> {
    tauri::async_runtime::spawn_blocking(work).await.ok()
}

async fn stored_grant(target: &Url) -> Option<Grant> {
    let account = target.to_string();
    let value = blocking(move || {
        keyring::Entry::new(KEYRING_SERVICE, &account)
            .and_then(|entry| entry.get_password())
            .ok()
    })
    .await??;
    let (connection_id, secret) = value.split_once(':')?;
    Some(Grant {
        connection_id: connection_id.into(),
        secret: secret.into(),
    })
}

// Returns false when the platform has no credential store; the grant is then not kept.
async fn store_grant(target: &Url, grant: &Grant) -> bool {
    let account = target.to_string();
    let value = format!("{}:{}", grant.connection_id, grant.secret);
    blocking(move || {
        keyring::Entry::new(KEYRING_SERVICE, &account)
            .and_then(|entry| entry.set_password(&value))
            .is_ok()
    })
    .await
    .unwrap_or(false)
}

async fn wipe_grant(target: &Url) {
    let account = target.to_string();
    let _ = blocking(move || {
        keyring::Entry::new(KEYRING_SERVICE, &account).and_then(|entry| entry.delete_credential())
    })
    .await;
}

async fn start_connection(
    client: &reqwest::Client,
    target: &Url,
    device_id: &str,
    challenge: &str,
) -> Result<ConnectionStart, String> {
    let endpoint = target
        .join("api/desktop/connections")
        .map_err(|_| "Could not initialize the server connection")?;
    let response = client
        .post(endpoint)
        .json(&serde_json::json!({
            "device_name": device_name(),
            "platform": std::env::consts::OS,
            "device_id": device_id,
            "challenge": challenge,
        }))
        .send()
        .await
        .map_err(|_| "The server is unreachable or its certificate is invalid")?;
    if !response.status().is_success() {
        return Err("The server does not support Desktop approval requests".into());
    }
    let start: ConnectionStart = serde_json::from_slice(
        &response
            .bytes()
            .await
            .map_err(|_| "The server returned an invalid Desktop approval request")?,
    )
    .map_err(|_| "The server returned an invalid Desktop approval request")?;
    let verification = target
        .join(&start.verification_url)
        .map_err(|_| "The server returned an invalid approval address")?;
    if !allowed_navigation(&target.origin(), &verification)
        || verification.path() != "/desktop-connect"
        || start.expires_in_ms == 0
        || start.expires_in_ms > 10 * 60 * 1000
    {
        return Err("The server returned an invalid approval address".into());
    }
    Ok(ConnectionStart {
        verification_url: verification.to_string(),
        ..start
    })
}

async fn cancel_approval(client: &reqwest::Client, target: &Url, start: &ConnectionStart) {
    if let Ok(endpoint) = target.join("api/desktop/connections/cancel") {
        let _ = client
            .post(endpoint)
            .json(&serde_json::json!({"request": start.request, "secret": start.secret}))
            .send()
            .await;
    }
}

async fn await_approval(
    client: &reqwest::Client,
    target: &Url,
    start: &ConnectionStart,
    verifier: &str,
    runtime: &ServerRuntime,
    generation: u64,
) -> Result<Grant, String> {
    let endpoint = target
        .join("api/desktop/connections/poll")
        .map_err(|_| "Could not initialize the server connection")?;
    let body = serde_json::to_vec(&serde_json::json!({
        "request": start.request,
        "secret": start.secret,
        "verifier": verifier,
    }))
    .map_err(|_| "Could not initialize the server connection")?;
    let deadline = Instant::now() + Duration::from_millis(start.expires_in_ms);
    loop {
        if !runtime.is_current(generation) {
            return Err("Connection cancelled".into());
        }
        if Instant::now() >= deadline {
            return Err("The approval request expired".into());
        }
        let response = client
            .post(endpoint.clone())
            .header(reqwest::header::CONTENT_TYPE, "application/json")
            .body(body.clone())
            .send()
            .await
            .map_err(|_| "The server became unavailable while waiting for approval")?;
        if !response.status().is_success() {
            return Err("The server refused the approval request".into());
        }
        let poll: ConnectionPoll = serde_json::from_slice(
            &response
                .bytes()
                .await
                .map_err(|_| "The server returned an invalid approval status")?,
        )
        .map_err(|_| "The server returned an invalid approval status")?;
        match poll.state.as_str() {
            "pending" => tokio::time::sleep(Duration::from_secs(1)).await,
            "approved" => {
                let (Some(connection_id), Some(secret)) = (poll.connection_id, poll.grant) else {
                    return Err("The server returned an invalid Desktop connection".into());
                };
                return Ok(Grant {
                    connection_id,
                    secret: token(secret)?,
                });
            }
            "denied" => return Err("Desktop access was denied".into()),
            "expired" => return Err("The approval request expired".into()),
            _ => return Err("The server refused the approval request".into()),
        }
    }
}

// Browser approval for a Desktop without a usable grant.
async fn approve(
    app: &tauri::AppHandle,
    client: &reqwest::Client,
    target: &Url,
    device_id: &str,
    runtime: &ServerRuntime,
    generation: u64,
) -> Result<Grant, String> {
    let verifier = random_secret();
    let start = start_connection(client, target, device_id, &challenge(&verifier)).await?;
    let result = async {
        if !runtime.is_current(generation) {
            return Err("Connection cancelled".to_string());
        }
        emit(app, "opening", Some(target), None, Some(&start.code), None);
        crate::native::open_external(start.verification_url.clone())?;
        await_approval(client, target, &start, &verifier, runtime, generation).await
    }
    .await;
    if result.is_err() {
        cancel_approval(client, target, &start).await;
    }
    result
}

// Exchanges the grant for a one-time sign-in ticket and keeps the rotated grant.
async fn sign_in_ticket(
    client: &reqwest::Client,
    target: &Url,
    grant: &Grant,
) -> Result<(String, Grant), String> {
    let response = client
        .post(
            target
                .join("api/desktop/connections/ticket")
                .map_err(|_| "Could not initialize the server connection")?,
        )
        .json(&serde_json::json!({
            "connection_id": grant.connection_id,
            "grant": grant.secret,
        }))
        .send()
        .await
        .map_err(|_| ADDRESS_CHANGED)?;
    if response.status() == reqwest::StatusCode::UNAUTHORIZED {
        wipe_grant(target).await;
        return Err(REVOKED.into());
    }
    if !response.status().is_success() {
        return Err("The server refused the Desktop connection".into());
    }
    let issued: TicketResponse = serde_json::from_slice(
        &response
            .bytes()
            .await
            .map_err(|_| "The server returned an invalid Desktop connection")?,
    )
    .map_err(|_| "The server returned an invalid Desktop connection")?;
    Ok((
        token(issued.ticket)?,
        Grant {
            connection_id: grant.connection_id.clone(),
            secret: token(issued.grant)?,
        },
    ))
}

// Returns the sign-in ticket and whether the grant was kept for the next launch.
async fn acquire(
    app: &tauri::AppHandle,
    target: &Url,
    device_id: &str,
    runtime: &ServerRuntime,
    generation: u64,
) -> Result<(String, bool), String> {
    let client = client()?;
    let grant = match stored_grant(target).await {
        Some(grant) => grant,
        None => approve(app, &client, target, device_id, runtime, generation).await?,
    };
    let (ticket, rotated) = sign_in_ticket(&client, target, &grant).await?;
    Ok((ticket, store_grant(target, &rotated).await))
}

fn lock_server_window(app: &tauri::AppHandle) {
    if let Some(server) = app.get_webview_window("server") {
        let _ = server.eval(LOCK_SERVER_SESSION);
    }
}

// Every way of closing the server window ends its session on the server first.
pub fn server_close_requested(app: &tauri::AppHandle) {
    let Some(server) = app.get_webview_window("server") else {
        return;
    };
    let _ = server.hide();
    lock_server_window(app);
    std::thread::spawn(move || {
        // The request is lost if the webview goes away before sending it.
        std::thread::sleep(LOCK_GRACE);
        let _ = server.destroy();
    });
}

#[tauri::command]
pub fn server_choice(app: tauri::AppHandle) -> Result<ServerChoice, String> {
    load(&app)
}

#[tauri::command]
pub async fn server_connect(
    app: tauri::AppHandle,
    address: String,
) -> Result<ServerChoice, String> {
    let target = match origin(&address) {
        Ok(target) => target,
        Err(error) => {
            emit_status(&app, "failed", None, Some(&error));
            return Err(error);
        }
    };
    if app.get_webview_window("server").is_some() {
        let error = "Close the current server window first".to_string();
        emit_status(&app, "failed", Some(&target), Some(&error));
        return Err(error);
    }
    if let Err(error) = ensure_private_session_support() {
        emit_status(&app, "failed", Some(&target), Some(&error));
        return Err(error);
    }

    let runtime = app.state::<ServerRuntime>();
    let generation = runtime.begin();
    emit_status(&app, "opening", Some(&target), None);
    let saved = match load(&app) {
        Ok(saved) => saved,
        Err(error) => {
            return fail(&app, &runtime, generation, &target, error);
        }
    };
    // A different address is a new connection: the grant for the old one is dropped.
    if let Some(previous) = saved
        .known_origin()
        .and_then(|value| Url::parse(value).ok())
    {
        if previous != target {
            wipe_grant(&previous).await;
        }
    }
    let device_id = saved
        .device_id
        .unwrap_or_else(|| URL_SAFE_NO_PAD.encode(uuid::Uuid::new_v4().as_bytes()));
    let (ticket, remembered) = match acquire(&app, &target, &device_id, &runtime, generation).await
    {
        Ok(value) => value,
        Err(error) if error == REVOKED => {
            let _finalize = runtime
                .finalize
                .lock()
                .map_err(|_| "Server connection state unavailable")?;
            // The next launch must not open the browser for a new approval by itself.
            let _ = save(
                &app,
                &ServerChoice {
                    origin: Some(target.to_string()),
                    selected: false,
                    device_id: Some(device_id),
                    previous_origin: None,
                },
            );
            if runtime.finish(generation) {
                emit_status(&app, "failed", Some(&target), Some(&error));
            }
            return Err(error);
        }
        Err(error) => return fail(&app, &runtime, generation, &target, error),
    };

    let _finalize = runtime
        .finalize
        .lock()
        .map_err(|_| "Server connection state unavailable")?;
    if !runtime.is_current(generation) {
        return Err("Connection cancelled".into());
    }
    let Some(main) = app.get_webview_window("main") else {
        let error = "Application window unavailable".to_string();
        runtime.finish(generation);
        emit_status(&app, "failed", Some(&target), Some(&error));
        return Err(error);
    };
    // Keep the shell on its current page while locking the local vault. Navigating
    // it here can remount DesktopGate and auto-connect again.
    crate::lock::lock_local_for_server(&app);
    let mut bootstrap = target
        .join("desktop-session")
        .map_err(|_| "Could not initialize the server connection")?;
    bootstrap.set_fragment(Some(&format!("ticket={ticket}")));
    let window = match WebviewWindowBuilder::new(&app, "server", WebviewUrl::External(bootstrap))
        .title(format!("Nedra — {}", target.host_str().unwrap_or_default()))
        .inner_size(1100.0, 800.0)
        .min_inner_size(640.0, 560.0)
        // Without centering, the default window offset pushes the bottom below the work area.
        .center()
        .prevent_overflow()
        .incognito(true)
        .on_navigation({
            let expected = target.origin();
            move |url| allowed_navigation(&expected, url)
        })
        .on_new_window(|_, _| tauri::webview::NewWindowResponse::Deny)
        .build()
    {
        Ok(window) => window,
        Err(_) => {
            let error = "Could not open the server window".to_string();
            runtime.finish(generation);
            emit_status(&app, "failed", Some(&target), Some(&error));
            return Err(error);
        }
    };
    let choice = connected_choice(&target, device_id);
    if let Err(error) = save(&app, &choice) {
        let _ = window.close();
        let _ = main.show();
        runtime.finish(generation);
        emit_status(&app, "failed", Some(&target), Some(&error));
        return Err(error);
    }
    let _ = main.hide();
    let _ = window.show();
    let _ = window.set_focus();
    runtime.finish(generation);
    emit(&app, "open", Some(&target), None, None, Some(remembered));
    Ok(choice)
}

fn fail(
    app: &tauri::AppHandle,
    runtime: &ServerRuntime,
    generation: u64,
    target: &Url,
    error: String,
) -> Result<ServerChoice, String> {
    let _finalize = runtime
        .finalize
        .lock()
        .map_err(|_| "Server connection state unavailable")?;
    if runtime.finish(generation) {
        emit_status(app, "failed", Some(target), Some(&error));
    }
    Err(error)
}

fn disconnect(app: &tauri::AppHandle) -> Result<ServerChoice, String> {
    let runtime = app.state::<ServerRuntime>();
    let _finalize = runtime
        .finalize
        .lock()
        .map_err(|_| "Server connection state unavailable")?;
    runtime.cancel();
    let choice = load(app);
    let had_window = if let Some(server) = app.get_webview_window("server") {
        let _ = server.close();
        true
    } else {
        false
    };
    if let Some(main) = app.get_webview_window("main") {
        let _ = main.show();
        let _ = main.set_focus();
    }
    if !had_window {
        let parsed = choice
            .as_ref()
            .ok()
            .and_then(|choice| choice.origin.as_deref())
            .and_then(|value| Url::parse(value).ok());
        emit_status(app, "closed", parsed.as_ref(), None);
    }
    choice
}

#[tauri::command]
pub fn server_disconnect(app: tauri::AppHandle) -> Result<ServerChoice, String> {
    disconnect(&app)
}

// Revokes the connection on the server and removes the grant; the address is forgotten.
#[tauri::command]
pub async fn server_forget(app: tauri::AppHandle) -> Result<ServerChoice, String> {
    if app.get_webview_window("server").is_some() {
        return Err("Close the server window first".into());
    }
    let saved = load(&app)?;
    if let Some(target) = saved
        .known_origin()
        .and_then(|value| Url::parse(value).ok())
    {
        if let Some(grant) = stored_grant(&target).await {
            let response = client()?
                .post(
                    target
                        .join("api/desktop/connections/revoke")
                        .map_err(|_| "Could not initialize the server connection")?,
                )
                .json(&serde_json::json!({
                    "connection_id": grant.connection_id,
                    "grant": grant.secret,
                }))
                .send()
                .await
                .map_err(|_| "The server is unreachable; the connection was not revoked")?;
            // 401 means it is already revoked.
            if !response.status().is_success()
                && response.status() != reqwest::StatusCode::UNAUTHORIZED
            {
                return Err("The server refused to revoke the connection".into());
            }
        }
        wipe_grant(&target).await;
    }
    let choice = ServerChoice {
        origin: None,
        selected: false,
        device_id: saved.device_id,
        previous_origin: None,
    };
    save(&app, &choice)?;
    Ok(choice)
}

pub fn disconnect_on_lock(app: &tauri::AppHandle) {
    let runtime = app.state::<ServerRuntime>();
    let Ok(_finalize) = runtime.finalize.lock() else {
        return;
    };
    let was_opening = runtime.cancel();
    let had_window = if let Some(server) = app.get_webview_window("server") {
        let _ = server.close();
        true
    } else {
        false
    };
    if was_opening && !had_window {
        emit_status(app, "closed", None, None);
    }
}

pub fn app_exit_requested(app: &tauri::AppHandle) {
    let runtime = app.state::<ServerRuntime>();
    runtime.mark_exiting();
    lock_server_window(app);
}

pub fn server_window_destroyed(app: &tauri::AppHandle) -> bool {
    let runtime = app.state::<ServerRuntime>();
    runtime.cancel();
    if runtime.is_exiting() {
        return false;
    }
    let parsed = load(app)
        .ok()
        .and_then(|choice| choice.origin)
        .and_then(|value| Url::parse(&value).ok());
    emit_status(app, "closed", parsed.as_ref(), None);
    true
}

#[tauri::command]
pub fn server_local(app: tauri::AppHandle) -> Result<ServerChoice, String> {
    let runtime = app.state::<ServerRuntime>();
    let _finalize = runtime
        .finalize
        .lock()
        .map_err(|_| "Server connection state unavailable")?;
    runtime.cancel();
    if app.get_webview_window("server").is_some() {
        return Err("Close the server window first".into());
    }
    crate::lock::lock_local(&app);
    let choice = local_choice(load(&app).ok());
    save(&app, &choice)?;
    if let Some(main) = app.get_webview_window("main") {
        let _ = main.show();
    }
    Ok(choice)
}

#[cfg(test)]
mod tests {
    use super::{
        allowed_navigation, challenge, connected_choice, local_choice, origin, random_secret,
        webview_version_at_least, ServerChoice, ServerRuntime,
    };

    #[test]
    fn only_plain_https_origins() {
        assert!(origin("https://vault.example").is_ok());
        for value in [
            "http://vault.example",
            "https://user@vault.example",
            "https://vault.example/other",
            "https://vault.example/?next=other",
            "https://vault.example/#x",
            "https://vault.example\n",
            "https://vault.exa\tmple",
        ] {
            assert!(origin(value).is_err(), "{value}");
        }
    }

    #[test]
    fn navigation_stays_on_the_exact_origin() {
        let expected = origin("https://vault.example:8443").unwrap().origin();
        for value in [
            "https://vault.example:8443/login",
            "https://vault.example:8443/api/items?next=/vault#entry",
        ] {
            assert!(allowed_navigation(
                &expected,
                &url::Url::parse(value).unwrap()
            ));
        }
        for value in [
            "http://vault.example:8443/",
            "https://vault.example/",
            "https://other.example:8443/",
            "https://user@vault.example:8443/",
        ] {
            assert!(!allowed_navigation(
                &expected,
                &url::Url::parse(value).unwrap()
            ));
        }
    }

    #[test]
    fn remote_window_is_outside_native_capabilities() {
        let capability: serde_json::Value =
            serde_json::from_str(include_str!("../capabilities/default.json")).unwrap();
        assert_eq!(capability["windows"], serde_json::json!(["main"]));
        assert!(capability.get("remote").is_none());
        assert!(capability["permissions"]
            .as_array()
            .unwrap()
            .iter()
            .any(|permission| permission == "allow-server-disconnect"));
    }

    #[test]
    fn cancelling_invalidates_an_in_flight_connection() {
        let runtime = ServerRuntime::default();
        let first = runtime.begin();
        assert!(runtime.is_current(first));
        runtime.cancel();
        assert!(!runtime.is_current(first));
        let second = runtime.begin();
        assert!(runtime.is_current(second));
        assert!(!runtime.is_current(first));
    }

    #[test]
    fn exit_cancels_an_in_flight_connection() {
        let runtime = ServerRuntime::default();
        let opening = runtime.begin();
        runtime.mark_exiting();
        assert!(runtime.is_exiting());
        assert!(!runtime.is_current(opening));
    }

    #[test]
    fn persisted_choice_contains_no_secret_and_local_remembers_the_server() {
        let server = connected_choice(
            &origin("https://vault.example:8443").unwrap(),
            "device".into(),
        );
        assert_eq!(
            serde_json::to_value(&server).unwrap(),
            serde_json::json!({
                "origin": "https://vault.example:8443/",
                "selected": true,
                "device_id": "device",
                "previous_origin": null
            })
        );
        let local = local_choice(Some(server));
        assert_eq!(local.origin, None);
        assert_eq!(local.known_origin(), Some("https://vault.example:8443/"));
        assert_eq!(local.device_id.as_deref(), Some("device"));
        assert_eq!(
            local_choice(Some(local)).known_origin(),
            Some("https://vault.example:8443/")
        );
        assert_eq!(
            serde_json::to_value(local_choice(None)).unwrap(),
            serde_json::json!({
                "origin": null,
                "selected": true,
                "device_id": null,
                "previous_origin": null
            })
        );
        assert!(serde_json::from_value::<ServerChoice>(serde_json::json!({
            "origin": "https://vault.example/",
            "selected": true,
            "grant": "must-not-be-accepted"
        }))
        .is_err());
    }

    #[test]
    fn pkce_values_match_the_server_format() {
        let verifier = random_secret();
        assert_eq!(verifier.len(), 43);
        assert_eq!(challenge(verifier.as_str()).len(), 43);
        // RFC 7636 appendix B vector.
        assert_eq!(
            challenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"),
            "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM"
        );
    }

    #[test]
    fn private_webview2_version_gate_fails_closed() {
        assert!(webview_version_at_least(
            "101.0.1210.39",
            &[101, 0, 1210, 39]
        ));
        assert!(webview_version_at_least("134.0.0.0", &[101, 0, 1210, 39]));
        assert!(!webview_version_at_least(
            "101.0.1210.38",
            &[101, 0, 1210, 39]
        ));
        assert!(!webview_version_at_least("invalid", &[101, 0, 1210, 39]));
    }
}
