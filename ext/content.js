console.log("JIRA EXT CONTENT LOADED");

let menu = null;

document.addEventListener("mouseup", (e) => {
  const text = window.getSelection().toString().trim();
  if (!text) {
    removeMenu();
    return;
  }
  showMenu(e.clientX, e.clientY, text);
});

function showMenu(x, y, text) {
  removeMenu();

  menu = document.createElement("div");
  menu.style.position = "fixed";
  menu.style.top = `${y + 10}px`;
  menu.style.left = `${x + 10}px`;
  menu.style.background = "#1D1F23";
  menu.style.color = "#fff";
  menu.style.padding = "6px";
  menu.style.borderRadius = "6px";
  menu.style.zIndex = "2147483647";
  menu.style.fontSize = "12px";
  menu.style.pointerEvents = "auto";
  menu.style.userSelect = "none";
  menu.style.boxShadow = "0 4px 12px rgba(0,0,0,0.4)";

  // ÇOK KRİTİK: document mouseup click'i yutmasın
  ["mousedown", "mouseup", "click"].forEach((ev) =>
    menu.addEventListener(ev, (e) => e.stopPropagation()),
  );

  const taskBtn = createButton("Create Task", () => {
    console.log("BUTTON HIT: TASK");
    send(text);
  });

  menu.append(taskBtn);
  document.documentElement.appendChild(menu);
}

function createButton(label, onClick) {
  const btn = document.createElement("div");
  btn.innerText = label;
  btn.style.padding = "4px 8px";
  btn.style.cursor = "pointer";
  btn.style.pointerEvents = "auto";

  btn.onmouseenter = () => (btn.style.background = "#333");
  btn.onmouseleave = () => (btn.style.background = "transparent");
  btn.onclick = onClick;

  return btn;
}

function removeMenu() {
  if (menu) {
    menu.remove();
    menu = null;
  }
}

function send(text) {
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
    })
    .catch((err) => {
      console.error("JIRA ERROR", err);
    });
}
