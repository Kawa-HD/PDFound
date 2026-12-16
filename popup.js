const scanBtn = document.getElementById("scanBtn");
const statusEl = document.getElementById("status");
const resultsEl = document.getElementById("results");
const actionsEl = document.getElementById("actions");
const copyBtn = document.getElementById("copyBtn");
const downloadBtn = document.getElementById("downloadBtn");
const siteLabel = document.getElementById("siteLabel");

// Extensions recherchées.
const EXTENSIONS = ["pdf", "sql", "csv", "xlsx", "xls"];

// Regex LINÉAIRE : une seule classe de caractères, aucun quantificateur imbriqué.
// -> évite le "catastrophic backtracking" qui gelait le popup sur les gros sites.
const PATTERN = /https?:\/\/[^\s"'<>\\]+\.(?:pdf|sql|csv|xlsx|xls)(?![a-z0-9])(?:\?[^\s"'<>\\]*)?/gi;

// Couleur du badge par type de fichier.
const TYPE_COLORS = {
  pdf: "#ef4444",
  sql: "#8b5cf6",
  csv: "#34d399",
  xls: "#22c55e",
  xlsx: "#22c55e",
};

let currentOrigin = null;
let foundUrls = [];
let scanEnCours = false; // verrou anti-double-clic

function setStatus(msg, kind) {
  statusEl.textContent = msg;
  statusEl.className = kind || "";
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// fetch avec timeout : si une requête se bloque, on l'abandonne au lieu de figer le scan.
async function fetchAvecTimeout(url, ms = 15000) {
  const ctrl = new AbortController();
  const id = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { credentials: "omit", signal: ctrl.signal });
  } finally {
    clearTimeout(id);
  }
}

function typeDeFichier(url) {
  const m = url.match(/\.(xlsx|xls|pdf|sql|csv)(?![a-z0-9])/i);
  return m ? m[1].toLowerCase() : "?";
}

function compteParType(urls) {
  const counts = {};
  for (const url of urls) {
    const t = typeDeFichier(url);
    counts[t] = (counts[t] || 0) + 1;
  }
  return counts;
}

// Extrait les URLs d'UNE page (pas de tout le site d'un coup) -> mémoire maîtrisée.
function extraitDepuisTexte(texte, cible) {
  const sansEchap = texte.replace(/\\\//g, "/"); // déséchappe les \/ du JSON
  let m;
  PATTERN.lastIndex = 0;
  while ((m = PATTERN.exec(sansEchap)) !== null) {
    let url = m[0];
    try { url = decodeURIComponent(url); } catch (e) { /* garde tel quel */ }
    cible.add(url);
  }
}

async function init() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !tab.url || !tab.url.startsWith("http")) {
    setStatus("Onglet non compatible (pas une page http/https).", "err");
    scanBtn.disabled = true;
    return;
  }
  const u = new URL(tab.url);
  currentOrigin = u.origin;
  siteLabel.textContent = u.hostname;
}

async function checkWordPress(origin) {
  try {
    const resp = await fetchAvecTimeout(`${origin}/wp-json/`);
    if (!resp.ok) return false;
    const data = await resp.json().catch(() => null);
    // L'index de l'API WP renvoie normalement un objet avec "namespaces" ou "routes".
    return !!(data && (data.namespaces || data.routes || data.name !== undefined));
  } catch (e) {
    return false;
  }
}

// Récupère les médias page par page, en extrayant au fur et à mesure.
// onPage(page, tailleTexte, totalPages, nbTrouves) sert à mettre à jour le statut.
async function scrapWpMedia(origin, onPage) {
  const perPage = 100;
  const MAX_PAGES = 500; // garde-fou
  const urls = new Set();
  let page = 1;
  let totalPages = null; // lu dans l'en-tête X-WP-TotalPages

  while (page <= MAX_PAGES) {
    const pageUrl = `${origin}/wp-json/wp/v2/media/?per_page=${perPage}&page=${page}`;
    let resp;
    try {
      resp = await fetchAvecTimeout(pageUrl);
    } catch (e) {
      break; // timeout ou réseau coupé : on s'arrête proprement
    }
    if (!resp.ok) break; // ex : 400 quand on dépasse le nombre de pages disponibles

    if (totalPages === null) {
      const h = resp.headers.get("X-WP-TotalPages");
      if (h) totalPages = parseInt(h, 10) || null;
    }

    const texte = await resp.text();
    const t = texte.trim();
    if (!t || t === "[]") break;

    // 1) Regex (sûre) sur le texte de la page.
    extraitDepuisTexte(texte, urls);

    // 2) Filet de sécurité : on lit proprement source_url via le JSON.
    let items = null;
    try {
      items = JSON.parse(texte);
      if (Array.isArray(items)) {
        for (const it of items) {
          if (it && typeof it.source_url === "string" &&
              /\.(pdf|sql|csv|xlsx|xls)(?![a-z0-9])/i.test(it.source_url)) {
            urls.add(it.source_url);
          }
        }
      }
    } catch (e) { /* pas du JSON : la regex a déjà fait le travail */ }

    onPage(page, texte.length, totalPages, urls.size);

    // Fin de pagination : dernière page atteinte, ou page incomplète.
    if (totalPages && page >= totalPages) break;
    if (Array.isArray(items) && items.length < perPage) break;

    page++;
    await sleep(150); // petite pause : on ne martèle pas le serveur
  }

  return [...urls].sort();
}

function renderResults(urls) {
  resultsEl.innerHTML = "";
  if (urls.length === 0) {
    resultsEl.classList.remove("show");
    actionsEl.classList.remove("show");
    return;
  }
  for (const url of urls) {
    const type = typeDeFichier(url);

    const a = document.createElement("a");
    a.href = url;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.style.display = "flex";
    a.style.alignItems = "center";
    a.style.gap = "8px";

    const badge = document.createElement("span");
    badge.textContent = type.toUpperCase();
    badge.style.flexShrink = "0";
    badge.style.fontSize = "9px";
    badge.style.fontWeight = "700";
    badge.style.padding = "2px 5px";
    badge.style.borderRadius = "4px";
    badge.style.color = "#0f1115";
    badge.style.background = TYPE_COLORS[type] || "#9ca3af";

    const label = document.createElement("span");
    label.textContent = url;
    label.style.wordBreak = "break-all";

    a.appendChild(badge);
    a.appendChild(label);
    resultsEl.appendChild(a);
  }
  resultsEl.classList.add("show");
  actionsEl.classList.add("show");
}

scanBtn.addEventListener("click", async () => {
  if (!currentOrigin || scanEnCours) return;
  scanEnCours = true;
  scanBtn.disabled = true;
  foundUrls = [];
  renderResults([]);
  setStatus("Vérification de l'API WordPress…");

  try {
    const isWp = await checkWordPress(currentOrigin);
    if (!isWp) {
      setStatus("Ce site ne semble pas exposer d'API REST WordPress (wp-json).", "warn");
      return;
    }

    setStatus("Site WordPress détecté. Récupération des médias…", "ok");

    foundUrls = await scrapWpMedia(currentOrigin, (page, size, total, trouves) => {
      const suff = total ? `/${total}` : "";
      setStatus(`Page ${page}${suff} récupérée — ${trouves} fichier(s) jusqu'ici…`, "ok");
    });

    if (foundUrls.length === 0) {
      setStatus("API WordPress trouvée, mais aucun fichier détecté sur ce site.", "warn");
    } else {
      const counts = compteParType(foundUrls);
      const detail = EXTENSIONS
        .filter((e) => counts[e])
        .map((e) => `${counts[e]} ${e.toUpperCase()}`)
        .join(", ");
      setStatus(`${foundUrls.length} fichier(s) trouvé(s) : ${detail}.`, "ok");
      renderResults(foundUrls);
    }
  } catch (e) {
    setStatus(`Erreur : ${e && e.message ? e.message : e}`, "err");
  } finally {
    scanEnCours = false;
    scanBtn.disabled = false;
  }
});

copyBtn.addEventListener("click", async () => {
  await navigator.clipboard.writeText(foundUrls.join("\n"));
  const old = copyBtn.textContent;
  copyBtn.textContent = "Copié !";
  setTimeout(() => (copyBtn.textContent = old), 1200);
});

downloadBtn.addEventListener("click", () => {
  const blob = new Blob([foundUrls.join("\n")], { type: "text/plain" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `pdffound_${(new URL(currentOrigin)).hostname}.txt`;
  a.click();
  URL.revokeObjectURL(url);
});

init();
