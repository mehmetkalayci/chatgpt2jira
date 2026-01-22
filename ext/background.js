chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: "create-task",
    title: "Create Jira Task",
    contexts: ["selection"],
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === "create-task") {
    chrome.tabs.sendMessage(tab.id, {
      action: "createTask",
      selectedText: info.selectionText,
    });
  }
});

// OAuth flow handlers
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === "OAUTH_CODE_RECEIVED") {
    exchangeCodeForToken(message.code, message.state)
      .then((result) => {
        sendResponse({ success: true, result });
      })
      .catch((error) => {
        console.error("Token exchange error:", error);
        sendResponse({ success: false, error: error.message });
      });
    return true; // Keep channel open for async response
  }

  if (message.type === "OAUTH_ERROR") {
    console.error("OAuth error:", message.error);
    sendResponse({ success: false });
    return true;
  }
});

async function exchangeCodeForToken(code, state) {
  try {
    // Get extension ID for redirect URI (must match Atlassian console)
    const extensionId = chrome.runtime.id;
    const redirectUri = `chrome-extension://${extensionId}/callback.html`;

    // Get OAuth settings from storage
    const settings = await new Promise((resolve) => {
      chrome.storage.sync.get(["oauthClientId", "oauthClientSecret"], resolve);
    });

    const manifest = chrome.runtime.getManifest();
    const clientId = settings.oauthClientId || manifest.oauth2?.client_id;
    
    if (!clientId) {
      throw new Error("OAuth client ID not configured");
    }

    if (!settings.oauthClientSecret) {
      throw new Error("OAuth client secret not saved. Please enter it in settings.");
    }

    // Exchange authorization code for access token
    const response = await fetch("https://auth.atlassian.com/oauth/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        grant_type: "authorization_code",
        client_id: clientId,
        client_secret: settings.oauthClientSecret,
        code: code,
        redirect_uri: redirectUri,
      }),
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(
        errorData.error_description || "Failed to exchange code for token",
      );
    }

    const tokenData = await response.json();

    // Get user's Jira instance URL and cloud ID
    const meResponse = await fetch("https://api.atlassian.com/me", {
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`,
      },
    });

    const meData = await meResponse.json();

    // Get list of accessible resources (Jira instances)
    const resourcesResponse = await fetch(
      "https://api.atlassian.com/oauth/token/accessible-resources",
      {
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`,
        },
      },
    );

    const resources = await resourcesResponse.json();

    // Find Jira Cloud instance
    const jiraResource = resources.find((r) => r.type === "jira");

    if (!jiraResource) {
      throw new Error("No Jira instance found");
    }

    // Save tokens and Jira info
    await new Promise((resolve) => {
      chrome.storage.sync.set({
        accessToken: tokenData.access_token,
        refreshToken: tokenData.refresh_token,
        jiraCloudId: jiraResource.id,
        jiraUrl: jiraResource.url,
        jiraAccessibleResources: resources,
        tokenExpiry:
          Date.now() +
          (tokenData.expires_in ? tokenData.expires_in * 1000 : 3600000),
      });
      resolve();
    });

    // Fetch and store projects
    await fetchAndStoreProjects(tokenData.access_token, jiraResource.id);

    return {
      success: true,
      jiraUrl: jiraResource.url,
      cloudId: jiraResource.id,
    };
  } catch (error) {
    console.error("Exchange error:", error);
    throw error;
  }
}

async function fetchAndStoreProjects(accessToken, cloudId) {
  try {
    const response = await fetch(
      `https://api.atlassian.com/ex/jira/${cloudId}/rest/api/3/project`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      },
    );

    if (!response.ok) {
      throw new Error(`Failed to fetch projects: ${response.statusText}`);
    }

    const projects = await response.json();

    // Store projects
    await new Promise((resolve) => {
      chrome.storage.sync.set({
        projects: projects,
      });
      resolve();
    });

    return projects;
  } catch (error) {
    console.error("Error fetching projects:", error);
    throw error;
  }
}

// Token refresh handler
async function refreshAccessToken() {
  try {
    const { refreshToken, oauthClientId, oauthClientSecret } =
      await new Promise((resolve) => {
        chrome.storage.sync.get(
          ["refreshToken", "oauthClientId", "oauthClientSecret"],
          resolve,
        );
      });

    if (!refreshToken) {
      throw new Error("No refresh token available");
    }

    const response = await fetch("https://auth.atlassian.com/oauth/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        grant_type: "refresh_token",
        client_id: oauthClientId,
        client_secret: oauthClientSecret,
        refresh_token: refreshToken,
      }),
    });

    if (!response.ok) {
      throw new Error("Failed to refresh token");
    }

    const tokenData = await response.json();

    // Update tokens
    await new Promise((resolve) => {
      chrome.storage.sync.set({
        accessToken: tokenData.access_token,
        refreshToken: tokenData.refresh_token,
        tokenExpiry:
          Date.now() +
          (tokenData.expires_in ? tokenData.expires_in * 1000 : 3600000),
      });
      resolve();
    });

    return tokenData.access_token;
  } catch (error) {
    console.error("Token refresh error:", error);
    throw error;
  }
}
