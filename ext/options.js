const statusMessage = document.getElementById("statusMessage");
const jiraUrl = document.getElementById("jiraUrl");
const jiraEmail = document.getElementById("jiraEmail");
const jiraToken = document.getElementById("jiraToken");
const loginBtn = document.getElementById("loginBtn");
const logoutBtn = document.getElementById("logoutBtn");
const saveBtn = document.getElementById("saveBtn");
const projectsList = document.getElementById("projectsList");
const projectSelect = document.getElementById("projectSelect");
const oauthLoginBtn = document.getElementById("oauthLoginBtn");
const oauthClientIdInput = document.getElementById("oauthClientIdInput");
const oauthClientSecretInput = document.getElementById("oauthClientSecretInput");
const saveOAuthBtn = document.getElementById("saveOAuthBtn");
const redirectUriDisplay = document.getElementById("redirectUriDisplay");
const copyRedirectUriBtn = document.getElementById("copyRedirectUriBtn");

let projects = [];
let selectedProjectKey = null;

// Display redirect URI on page load
function displayRedirectUri() {
  const redirectUri = `https://chatgpt-jira-worker.mmtkalayci.workers.dev/oauth-callback`;
  redirectUriDisplay.textContent = redirectUri;
}

// Load saved settings on page load
document.addEventListener("DOMContentLoaded", () => {
  displayRedirectUri();
  
  // Check if this is OAuth callback
  const params = new URLSearchParams(window.location.search);
  const code = params.get("code");
  const state = params.get("state");
  const error = params.get("error");

  if (code) {
    // Handle OAuth callback
    showStatus("Processing authorization...", "loading");
    chrome.runtime.sendMessage(
      {
        type: "OAUTH_CODE_RECEIVED",
        code: code,
        state: state,
      },
      (response) => {
        if (response && response.success) {
          showStatus("Successfully logged in with Jira!", "success");
          setTimeout(() => {
            // Clean up URL
            window.history.replaceState(
              {},
              document.title,
              window.location.pathname,
            );
            loadSettings();
          }, 1500);
        } else {
          showStatus(
            response?.error || "Failed to exchange code for token",
            "error",
          );
          window.history.replaceState(
            {},
            document.title,
            window.location.pathname,
          );
        }
      },
    );
  } else if (error) {
    showStatus(`OAuth error: ${error}`, "error");
    window.history.replaceState({}, document.title, window.location.pathname);
  } else {
    // Normal page load
    loadSettings();
  }
});

oauthLoginBtn.addEventListener("click", initiateOAuthFlow);
loginBtn.addEventListener("click", loginToJira);
logoutBtn.addEventListener("click", logout);
saveBtn.addEventListener("click", saveSettings);
saveOAuthBtn.addEventListener("click", saveOAuthSettings);
copyRedirectUriBtn.addEventListener("click", copyRedirectUri);

function showStatus(message, type = "info") {
  statusMessage.textContent = message;
  statusMessage.className = `status-message ${type}`;
  if (type !== "loading") {
    setTimeout(() => {
      statusMessage.className = "status-message";
    }, 5000);
  }
}

async function initiateOAuthFlow() {
  try {
    oauthLoginBtn.disabled = true;
    showStatus("Opening Jira login...", "loading");

    const redirectUri = `https://chatgpt-jira-worker.mmtkalayci.workers.dev/oauth-callback`;

    // Get client ID from storage or manifest as fallback
    const { oauthClientId: storedClientId } = await new Promise((resolve) => {
      chrome.storage.sync.get(["oauthClientId"], resolve);
    });

    const manifestClientId = chrome.runtime.getManifest()?.oauth2?.client_id;
    const oauthClientId = storedClientId || manifestClientId;

    if (!oauthClientId) {
      showStatus("OAuth not configured. Using API token login.", "error");
      oauthLoginBtn.disabled = false;
      return;
    }

    // Persist manifest client id into storage for later token refresh if needed
    if (!storedClientId && manifestClientId) {
      chrome.storage.sync.set({ oauthClientId: manifestClientId });
    }

    // Generate state for CSRF protection
    const state = Math.random().toString(36).substring(7);

    // Open OAuth authorization URL
    const authUrl = new URL("https://auth.atlassian.com/authorize");
    authUrl.searchParams.set("client_id", oauthClientId);
    authUrl.searchParams.set("redirect_uri", redirectUri);
    authUrl.searchParams.set("response_type", "code");
    authUrl.searchParams.set("state", state);
    authUrl.searchParams.set(
      "scope",
      [
        "read:me",
        "read:jira-work",
        "write:jira-work",
        "manage:jira-project",
      ].join(" "),
    );
    authUrl.searchParams.set("prompt", "consent");

    // Store state for verification
    await new Promise((resolve) => {
      chrome.storage.sync.set({ oauthState: state }, resolve);
    });

    // Use popup window instead of chrome.identity (Atlassian blocks it)
    const width = 500;
    const height = 700;
    const left = screen.width / 2 - width / 2;
    const top = screen.height / 2 - height / 2;

    // Open in popup and handle the callback manually
    const authWindow = window.open(
      authUrl.toString(),
      "jira_oauth",
      `width=${width},height=${height},left=${left},top=${top},resizable=yes,scrollbars=yes`
    );

    if (!authWindow) {
      showStatus("Failed to open authorization window. Check popup blockers.", "error");
      oauthLoginBtn.disabled = false;
      return;
    }

    // Listen for message from callback page
    const handleCallback = (event) => {
      // Verify origin
      if (event.origin !== window.location.origin) return;
      
      if (event.data.type === "OAUTH_CODE") {
        window.removeEventListener("message", handleCallback);
        clearInterval(pollInterval);
        if (authWindow && !authWindow.closed) authWindow.close();

        oauthLoginBtn.disabled = false;
        const { code, state: returnedState } = event.data;

        if (!code) {
          showStatus("No authorization code received", "error");
          return;
        }

        // Exchange code for token
        chrome.runtime.sendMessage(
          {
            type: "OAUTH_CODE_RECEIVED",
            code,
            state: returnedState,
          },
          (response) => {
            if (response && response.success) {
              showStatus("Successfully logged in with Jira!", "success");
              loadSettings();
            } else {
              showStatus(
                response?.error || "Failed to exchange code for token",
                "error"
              );
            }
          }
        );
      }
    };

    window.addEventListener("message", handleCallback);

    // Fallback: poll for window closed (in case callback message doesn't arrive)
    const pollInterval = setInterval(() => {
      if (authWindow.closed) {
        clearInterval(pollInterval);
        window.removeEventListener("message", handleCallback);
        oauthLoginBtn.disabled = false;
      }
    }, 500);
  } catch (error) {
    console.error("OAuth flow error:", error);
    showStatus(`Error: ${error.message}`, "error");
    oauthLoginBtn.disabled = false;
  }
}

function loadSettings() {
  chrome.storage.sync.get(
    [
      "jiraUrl",
      "jiraEmail",
      "jiraToken",
      "projects",
      "selectedProjectKey",
      "accessToken",
      "jiraCloudId",
      "oauthClientId",
      "oauthClientSecret",
    ],
    (result) => {
      // Prefill OAuth fields
      const manifestClientId = chrome.runtime.getManifest()?.oauth2?.client_id;
      oauthClientIdInput.value = result.oauthClientId || manifestClientId || "";
      oauthClientSecretInput.value = result.oauthClientSecret || "";

      if (result.accessToken) {
        // OAuth login
        showAuthenticatedUI();
        projects = result.projects || [];
        selectedProjectKey = result.selectedProjectKey;
        if (projects.length > 0) {
          displayProjects();
        }
      } else if (result.jiraUrl) {
        // API token login
        jiraUrl.value = result.jiraUrl;
        jiraEmail.value = result.jiraEmail;
        jiraToken.value = result.jiraToken;
        projects = result.projects || [];
        selectedProjectKey = result.selectedProjectKey;

        showAuthenticatedUI();

        if (projects.length > 0) {
          displayProjects();
        }
      }
    },
  );
}

function saveOAuthSettings() {
  const clientId = oauthClientIdInput.value.trim();
  const clientSecret = oauthClientSecretInput.value.trim();

  if (!clientId || !clientSecret) {
    showStatus("Please enter both Client ID and Secret", "error");
    return;
  }

  chrome.storage.sync.set({
    oauthClientId: clientId,
    oauthClientSecret: clientSecret,
  }, () => {
    showStatus("OAuth settings saved", "success");
  });
}

async function loginToJira() {
  const url = jiraUrl.value.trim();
  const email = jiraEmail.value.trim();
  const token = jiraToken.value.trim();

  if (!url || !email || !token) {
    showStatus("Please fill in all fields", "error");
    return;
  }

  showStatus("Logging in and fetching projects...", "loading");
  loginBtn.disabled = true;

  try {
    // Test connection and fetch projects
    const response = await fetch(`${url}/rest/api/3/project`, {
      method: "GET",
      headers: {
        Authorization: `Basic ${btoa(email + ":" + token)}`,
        "Content-Type": "application/json",
      },
    });

    if (!response.ok) {
      throw new Error(`Login failed: ${response.statusText}`);
    }

    const data = await response.json();
    projects = data;

    // Save to storage
    chrome.storage.sync.set({
      jiraUrl: url,
      jiraEmail: email,
      jiraToken: token,
      projects: projects,
    });

    showStatus(
      `Successfully logged in! Found ${projects.length} projects`,
      "success",
    );
    showAuthenticatedUI();
    displayProjects();
  } catch (error) {
    showStatus(`Error: ${error.message}`, "error");
    console.error("Login error:", error);
  } finally {
    loginBtn.disabled = false;
  }
}

function showAuthenticatedUI() {
  loginBtn.style.display = "none";
  logoutBtn.style.display = "block";
  saveBtn.style.display = "block";
  projectsList.style.display = "block";
  projectSelect.style.display = "block";
}

function showUnauthenticatedUI() {
  loginBtn.style.display = "block";
  logoutBtn.style.display = "none";
  saveBtn.style.display = "none";
  projectsList.style.display = "none";
  projectSelect.style.display = "none";
}

function displayProjects() {
  projectsList.innerHTML = "";

  if (projects.length === 0) {
    projectsList.innerHTML =
      '<p style="color: #999; text-align: center; padding: 20px;">No projects found</p>';
    return;
  }

  projects.forEach((project) => {
    const item = document.createElement("div");
    item.className = "project-item";
    if (project.key === selectedProjectKey) {
      item.classList.add("selected");
    }

    item.innerHTML = `
      <div>
        <div class="project-name">${project.name}</div>
        <div class="project-key">${project.key}</div>
      </div>
      ${project.key === selectedProjectKey ? '<span class="check-icon">✓</span>' : ""}
    `;

    item.addEventListener("click", () => selectProject(project));
    projectsList.appendChild(item);
  });

  // Also populate select dropdown
  projectSelect.innerHTML = '<option value="">Select a project...</option>';
  projects.forEach((project) => {
    const option = document.createElement("option");
    option.value = project.key;
    option.textContent = `${project.name} (${project.key})`;
    projectSelect.appendChild(option);
  });

  if (selectedProjectKey) {
    projectSelect.value = selectedProjectKey;
  }
}

function selectProject(project) {
  selectedProjectKey = project.key;
  displayProjects();
}

function saveSettings() {
  if (!selectedProjectKey) {
    showStatus("Please select a default project", "error");
    return;
  }

  chrome.storage.sync.set({
    selectedProjectKey: selectedProjectKey,
  });

  showStatus("Settings saved successfully!", "success");
}

function logout() {
  if (confirm("Are you sure you want to logout?")) {
    chrome.storage.sync.remove(
      [
        "jiraUrl",
        "jiraEmail",
        "jiraToken",
        "projects",
        "selectedProjectKey",
        "accessToken",
        "refreshToken",
        "jiraCloudId",
        "jiraUrl",
      ],
      () => {
        jiraUrl.value = "";
        jiraEmail.value = "";
        jiraToken.value = "";
        projects = [];
        selectedProjectKey = null;
        showUnauthenticatedUI();
        projectsList.innerHTML = "";
        showStatus("Logged out successfully", "success");
      },
    );
  }
}

function copyRedirectUri() {
  const text = redirectUriDisplay.textContent;
  navigator.clipboard.writeText(text).then(() => {
    showStatus("Redirect URI copied to clipboard!", "success");
  }).catch(() => {
    showStatus("Failed to copy", "error");
  });
}
