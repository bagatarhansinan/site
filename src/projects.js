const API_BASE = "https://api.bagatarhan.com.tr";

function bindGlassGlare(el) {
  el.addEventListener("pointermove", (e) => {
    const r = el.getBoundingClientRect();
    el.style.setProperty("--mx", `${((e.clientX - r.left) / r.width) * 100}%`);
    el.style.setProperty("--my", `${((e.clientY - r.top) / r.height) * 100}%`);
  });
}

function createProjectCard(p) {
  const a = document.createElement("a");
  a.className = "card glass";
  a.href = p.url || "#";
  if (/^https?:\/\//i.test(a.href)) {
    a.target = "_blank";
    a.rel = "noopener";
  }

  const thumb = document.createElement("div");
  thumb.className = "thumb";
  if (p.image_url) {
    const img = document.createElement("img");
    img.className = "shot";
    img.src = p.image_url;
    img.alt = p.title || "";
    img.loading = "lazy";
    if (p.image_pos) img.style.objectPosition = p.image_pos;
    thumb.append(img);
  }
  const dl = document.createElement("span");
  dl.className = "dl";
  dl.textContent = p.hover_label || "> incele_";
  thumb.append(dl);

  const info = document.createElement("div");
  const b = document.createElement("b");
  b.textContent = p.title || "";
  const sp = document.createElement("span");
  sp.textContent = p.subtitle || "";
  info.append(b, sp);

  a.append(thumb, info);
  bindGlassGlare(a);
  return a;
}

export async function initProjects() {
  const grid = document.querySelector(".grid");
  if (!grid) return;
  try {
    const res = await fetch(`${API_BASE}/api/projects`);
    if (!res.ok) return;
    const data = await res.json();
    if (!Array.isArray(data.projects) || data.projects.length === 0) return;
    const frag = document.createDocumentFragment();
    for (const p of data.projects) {
      frag.append(createProjectCard(p));
    }
    grid.replaceChildren(frag);
    const cnt = document.getElementById("proj-count");
    if (cnt) cnt.textContent = String(data.projects.length);
  } catch {
    // API erişilemezse statik HTML kartları kalır
  }
}
