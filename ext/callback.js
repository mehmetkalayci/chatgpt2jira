// Callback page - receives authorization code and sends it back to opener
const params = new URLSearchParams(window.location.search);
const code = params.get("code");
const state = params.get("state");
const error = params.get("error");

const messageEl = document.getElementById("message");

if (error) {
  messageEl.textContent = `Error: ${error}`;
  messageEl.style.color = "red";
  window.setTimeout(() => {
    window.close();
  }, 2000);
} else if (code) {
  // Send code to opener (options.html)
  if (window.opener && !window.opener.closed) {
    window.opener.postMessage(
      {
        type: "OAUTH_CODE",
        code: code,
        state: state,
      },
      "*"
    );
    messageEl.textContent = "✓ Authorization successful! Closing...";
    messageEl.style.color = "green";
    window.setTimeout(() => {
      window.close();
    }, 1500);
  } else {
    messageEl.textContent = "Error: Opener window closed";
    messageEl.style.color = "red";
  }
} else {
  messageEl.textContent = "Error: No authorization code received";
  messageEl.style.color = "red";
}
