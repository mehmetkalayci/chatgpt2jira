console.log("JIRA EXT CONTENT LOADED");

// Background script'ten mesaj al
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === "createTask") {
    // Get stored settings and create task
    chrome.storage.sync.get(
      ["jiraUrl", "jiraEmail", "jiraToken", "selectedProjectKey", "accessToken", "jiraCloudId"],
      (result) => {
        if (!result.selectedProjectKey) {
          alert("Please configure default project in extension settings");
          return;
        }

        if (result.accessToken) {
          // OAuth login
          send(
            message.selectedText,
            null,
            null,
            null,
            result.selectedProjectKey,
            result.accessToken,
            result.jiraCloudId
          );
        } else if (result.jiraUrl && result.jiraEmail && result.jiraToken) {
          // API token login
          send(
            message.selectedText,
            result.jiraUrl,
            result.jiraEmail,
            result.jiraToken,
            result.selectedProjectKey
          );
        } else {
          alert("Please configure your Jira connection in extension settings");
        }
      }
    );
  }
});

function send(text, jiraUrl, jiraEmail, jiraToken, projectKey, accessToken, cloudId) {
  if (accessToken && cloudId) {
    // Use OAuth token
    createTaskViaOAuth(text, accessToken, cloudId, projectKey);
  } else if (jiraUrl && jiraEmail && jiraToken) {
    // Use API token
    createTaskViaJiraAPI(text, jiraUrl, jiraEmail, jiraToken, projectKey);
  }
}

function createTaskViaJiraAPI(text, jiraUrl, jiraEmail, jiraToken, projectKey) {
  // Extract first 100 chars as summary
  const summary = text.substring(0, 100);
  const description = text.length > 100 ? text : undefined;

  const issueData = {
    fields: {
      project: {
        key: projectKey,
      },
      summary: summary,
      issuetype: {
        name: "Task",
      },
    },
  };

  if (description) {
    issueData.fields.description = {
      version: 3,
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: description,
            },
          ],
        },
      ],
    };
  }

  fetch(`${jiraUrl}/rest/api/3/issue`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${btoa(jiraEmail + ":" + jiraToken)}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(issueData),
  })
    .then((res) => {
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}: ${res.statusText}`);
      }
      return res.json();
    })
    .then((data) => {
      console.log("JIRA TASK CREATED", data);
      showNotification(
        `Task created: ${data.key}`,
        `https://${new URL(jiraUrl).hostname}/browse/${data.key}`
      );
    })
    .catch((err) => {
      console.error("JIRA ERROR", err);
      showNotification("Failed to create task", "error");
    });
}

function createTaskViaWorker(text) {
  fetch("https://chatgpt-jira-worker.mmtkalayci.workers.dev", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      projectKey: "TP1",
      text: text,
    }),
  })
    .then((res) => res.text())
    .then((data) => {
      console.log("JIRA RESPONSE", data);
      showNotification("Task created", "success");
    })
    .catch((err) => {
      console.error("JIRA ERROR", err);
      showNotification("Failed to create task", "error");
    });
}

function createTaskViaOAuth(text, accessToken, cloudId, projectKey) {
  // Extract first 100 chars as summary
  const summary = text.substring(0, 100);
  const description = text.length > 100 ? text : undefined;

  const issueData = {
    fields: {
      project: {
        key: projectKey,
      },
      summary: summary,
      issuetype: {
        name: "Task",
      },
    },
  };

  if (description) {
    issueData.fields.description = {
      version: 3,
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: description,
            },
          ],
        },
      ],
    };
  }

  fetch(`https://api.atlassian.com/ex/jira/${cloudId}/rest/api/3/issue`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(issueData),
  })
    .then((res) => {
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}: ${res.statusText}`);
      }
      return res.json();
    })
    .then((data) => {
      console.log("JIRA TASK CREATED", data);
      // Get Jira URL for notification
      chrome.storage.sync.get(["jiraUrl"], (result) => {
        const jiraUrl = result.jiraUrl || "jira";
        showNotification(
          `Task created: ${data.key}`,
          `${jiraUrl}/browse/${data.key}`
        );
      });
    })
    .catch((err) => {
      console.error("JIRA ERROR", err);
      showNotification("Failed to create task", "error");
    });
}

function showNotification(message, urlOrType = "success") {
  const isUrl = urlOrType && urlOrType.startsWith("http");
  const notif = document.createElement("div");
  notif.style.position = "fixed";
  notif.style.top = "20px";
  notif.style.right = "20px";
  notif.style.padding = "16px 20px";
  notif.style.background = urlOrType === "error" ? "#f44336" : "#4caf50";
  notif.style.color = "white";
  notif.style.borderRadius = "4px";
  notif.style.zIndex = "2147483647";
  notif.style.boxShadow = "0 4px 12px rgba(0,0,0,0.3)";
  notif.style.fontFamily = "Arial, sans-serif";
  notif.style.fontSize = "14px";
  notif.style.cursor = isUrl ? "pointer" : "default";

  if (isUrl) {
    notif.textContent = message + " (Click to view)";
    notif.style.cursor = "pointer";
    notif.onclick = () => window.open(urlOrType, "_blank");
  } else {
    notif.textContent = message;
  }

  document.documentElement.appendChild(notif);

  setTimeout(() => {
    notif.style.transition = "opacity 0.3s";
    notif.style.opacity = "0";
    setTimeout(() => notif.remove(), 300);
  }, 4000);
}
