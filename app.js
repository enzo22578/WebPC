import { config } from "./config.js";
import { estimateFps } from "./fps-estimator.js";

const FIELDS = [
  "id", "titre", "prix", "lien", "lien_vinted", "statut", "specs",
  "image_url", "galerie_urls", "fps_estimes", "description", "maj_le", "commentaire_ai"
];
const REQUIRED_FIELDS = FIELDS.filter((field) => field !== "commentaire_ai");
const PLACEHOLDER_IMAGE = "./assets/pc-placeholder.svg";
const elements = {
  available: document.querySelector("#available-grid"),
  sold: document.querySelector("#sold-grid"),
  availableCount: document.querySelector("#available-count"),
  soldCount: document.querySelector("#sold-count"),
  availableEmpty: document.querySelector("#available-empty"),
  soldEmpty: document.querySelector("#sold-empty"),
  search: document.querySelector("#search-input"),
  sort: document.querySelector("#sort-select"),
  dialog: document.querySelector("#pc-dialog"),
  dialogContent: document.querySelector("#dialog-content"),
  status: document.querySelector("#status-message")
};
let pcs = [];
let lastFocusedElement = null;

function text(value) {
  return value == null ? "" : String(value).trim();
}

function safeHttpUrl(value) {
  const candidate = text(value);
  if (!candidate) return "";
  try {
    const url = new URL(candidate);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : "";
  } catch {
    return "";
  }
}

function normalizeRecord(record) {
  return Object.fromEntries(FIELDS.map((field) => [field, text(record[field])]));
}

function normalizeStatus(value) {
  return text(value).replace(/\s+/g, " ").toLocaleLowerCase("fr");
}

function parseDate(value) {
  const dateText = text(value);
  const frenchDate = dateText.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (frenchDate) {
    const [, dayText, monthText, yearText] = frenchDate;
    const day = Number(dayText);
    const month = Number(monthText);
    const year = Number(yearText);
    const date = new Date(year, month - 1, day);
    if (date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day) {
      return date;
    }
    return null;
  }
  if (!dateText) return null;
  const date = new Date(dateText);
  return Number.isNaN(date.getTime()) ? null : date;
}

function parseCsv(csvText) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  const input = csvText.replace(/^\uFEFF/, "");

  for (let index = 0; index < input.length; index += 1) {
    const character = input[index];
    if (quoted) {
      if (character === '"') {
        if (input[index + 1] === '"') {
          cell += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += character;
      }
    } else if (character === '"' && cell.length === 0) {
      quoted = true;
    } else if (character === ",") {
      row.push(cell);
      cell = "";
    } else if (character === "\r" || character === "\n") {
      row.push(cell);
      if (row.some((value) => value !== "")) rows.push(row);
      row = [];
      cell = "";
      if (character === "\r" && input[index + 1] === "\n") index += 1;
    } else {
      cell += character;
    }
  }
  if (quoted) throw new Error("Le CSV contient un champ entre guillemets non terminé.");
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    if (row.some((value) => value !== "")) rows.push(row);
  }
  if (rows.length === 0) return [];

  const headers = rows[0].map((header) => header.trim());
  const missing = REQUIRED_FIELDS.filter((field) => !headers.includes(field));
  if (missing.length) {
    throw new Error(`Colonnes CSV manquantes : ${missing.join(", ")}.`);
  }
  return rows.slice(1).map((values) => {
    const record = {};
    headers.forEach((header, index) => {
      record[header] = values[index] ?? "";
    });
    return normalizeRecord(record);
  });
}

function parsePairs(value) {
  return text(value)
    .split(";")
    .map((pair) => {
      const separator = pair.indexOf(":");
      if (separator < 0) return { label: "", value: pair.trim() };
      return {
        label: pair.slice(0, separator).trim(),
        value: pair.slice(separator + 1).trim()
      };
    })
    .filter((pair) => pair.label || pair.value);
}

function parseGallery(pc) {
  const candidates = [pc.image_url, ...text(pc.galerie_urls).split(/[|,]/)];
  return [...new Set(candidates.map(safeHttpUrl).filter(Boolean))];
}

function formatPrice(value) {
  const amount = Number(text(value).replace(/\s/g, "").replace(",", "."));
  if (!Number.isFinite(amount) || amount < 0) return "";
  return new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0
  }).format(amount);
}

function formatDate(value) {
  const date = parseDate(value);
  if (!date) return "";
  return new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric" }).format(date);
}

function makeElement(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content !== undefined) node.textContent = content;
  return node;
}

function makeAnchor(url, label, className, newTab = true) {
  const safeUrl = safeHttpUrl(url);
  if (!safeUrl) return null;
  const anchor = makeElement("a", className, label);
  anchor.href = safeUrl;
  if (newTab) {
    anchor.target = "_blank";
    anchor.rel = "noopener noreferrer";
  }
  return anchor;
}

function setImage(image, url) {
  const placeholderUrl = new URL(PLACEHOLDER_IMAGE, document.baseURI).href;
  if (image.dataset.fallbackHandler !== "attached") {
    image.addEventListener("error", () => {
      if (image.src !== placeholderUrl) image.src = placeholderUrl;
    });
    image.dataset.fallbackHandler = "attached";
  }
  image.src = safeHttpUrl(url) || PLACEHOLDER_IMAGE;
}

function fillConfig() {
  const siteName = text(config.SITE_NAME) || "Catalogue PC";
  document.querySelectorAll("[data-site-name]").forEach((node) => { node.textContent = siteName; });
  document.querySelectorAll("[data-city]").forEach((node) => {
    node.textContent = text(config.CITY_LABEL) || "votre région";
  });
  document.title = `${siteName} — PC gamers d'occasion`;
  document.querySelectorAll("[data-profile-link]").forEach((node) => {
    const url = safeHttpUrl(config.LEBONCOIN_PROFILE_URL);
    node.hidden = !url;
    if (url) node.href = url;
  });
  document.querySelectorAll("[data-vinted-link]").forEach((node) => {
    const url = safeHttpUrl(config.VINTED_PROFILE_URL);
    node.hidden = !url;
    if (url) node.href = url;
  });
  document.querySelector("#current-year").textContent = String(new Date().getFullYear());
}

function setupContactForm() {
  const form = document.querySelector("#contact-form");
  const configuredEndpoint = safeHttpUrl(config.CONTACT_SCRIPT_URL);
  const endpointUrl = configuredEndpoint ? new URL(configuredEndpoint) : null;
  const endpoint = endpointUrl &&
    endpointUrl.protocol === "https:" &&
    endpointUrl.hostname === "script.google.com" &&
    /^\/macros\/s\/[^/]+\/exec$/.test(endpointUrl.pathname)
    ? endpointUrl.href
    : "";
  const panel = document.querySelector("#chat-panel");
  const toggle = document.querySelector("#chat-toggle");
  const close = document.querySelector("#chat-close");
  const submitButton = form.querySelector(".contact-submit");
  const status = document.querySelector("#contact-status");
  const notice = document.querySelector("#chat-config-notice");
  const frame = document.querySelector("#contact-response-frame");
  let activeRequestId = "";
  let timeoutId = 0;
  let openedAt = 0;

  if (endpoint) {
    form.action = endpoint;
  } else {
    notice.hidden = false;
    submitButton.disabled = true;
  }

  const setOpen = (open) => {
    panel.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    if (open) {
      openedAt = Date.now();
      form.elements.name.focus();
    } else {
      toggle.focus();
    }
  };
  toggle.addEventListener("click", () => setOpen(panel.hidden));
  close.addEventListener("click", () => setOpen(false));

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!endpoint || submitButton.disabled) return;
    status.classList.remove("is-error");
    status.textContent = "Envoi en cours…";
    submitButton.disabled = true;
    activeRequestId = crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    form.elements.request_id.value = activeRequestId;
    form.elements.started_at.value = String(openedAt || Date.now());
    form.submit();

    window.clearTimeout(timeoutId);
    timeoutId = window.setTimeout(() => {
      if (!activeRequestId) return;
      activeRequestId = "";
      submitButton.disabled = false;
      status.classList.add("is-error");
      status.textContent = "Aucune confirmation reçue. Réessaie dans un instant.";
    }, 20000);
  });

  window.addEventListener("message", (event) => {
    if (event.source !== frame.contentWindow || event.data?.type !== "webpc-contact-result") return;
    if (!activeRequestId || event.data.requestId !== activeRequestId) return;
    window.clearTimeout(timeoutId);
    activeRequestId = "";
    submitButton.disabled = !endpoint;
    status.classList.toggle("is-error", !event.data.success);
    status.textContent = event.data.success
      ? "Message envoyé. Merci, je te répondrai par e-mail."
      : "L’envoi n’a pas abouti. Vérifie le formulaire et réessaie.";
    if (event.data.success) {
      form.reset();
      openedAt = Date.now();
    }
  });
}

function makeCard(pc, sold = false) {
  const card = makeElement("article", `pc-card${sold ? " is-sold" : ""}`);
  const cover = makeElement("div", "card-cover");
  const image = document.createElement("img");
  image.loading = "lazy";
  image.decoding = "async";
  setImage(image, safeHttpUrl(pc.image_url) || parseGallery(pc)[0]);
  cover.append(image);
  const badge = makeElement("span", `status-badge${sold ? " badge-sold" : ""}`, sold ? "VENDU" : "Disponible");
  cover.append(badge);
  if (pc.maj_le) cover.append(makeElement("span", "card-date", formatDate(pc.maj_le)));
  card.append(cover);

  const body = makeElement("div", "card-body");
  const titleRow = makeElement("div", "card-title-row");
  titleRow.append(makeElement("h3", "card-title", pc.titre || "PC Gamer"));
  if (!sold && formatPrice(pc.prix)) titleRow.append(makeElement("strong", "card-price", formatPrice(pc.prix)));
  if (sold && config.SHOW_SOLD_PRICES && formatPrice(pc.prix)) titleRow.append(makeElement("strong", "card-price", formatPrice(pc.prix)));
  body.append(titleRow);

  const specs = parsePairs(pc.specs).filter(({ value }) => value);
  const summary = makeElement("div", "spec-summary");
  const chosen = ["CPU", "GPU", "RAM", "Stockage", "SSD"];
  const shown = specs.filter((spec) => chosen.some((label) => spec.label.toLowerCase().startsWith(label.toLowerCase()))).slice(0, 4);
  (shown.length ? shown : specs.slice(0, 4)).forEach((spec) => {
    const item = makeElement("span", "spec-chip");
    if (spec.label) item.append(makeElement("b", "", `${spec.label} `));
    item.append(document.createTextNode(spec.value));
    summary.append(item);
  });
  if (summary.childElementCount) body.append(summary);
  if (pc.commentaire_ai) {
    body.append(makeElement("p", "pc-commentary", pc.commentaire_ai));
  }

  const actions = makeElement("div", "card-actions");
  const details = makeElement("button", "button button-outline", "Voir la fiche");
  details.type = "button";
  details.addEventListener("click", () => openDetails(pc));
  actions.append(details);
  if (!sold) {
    const buy = makeAnchor(pc.lien, "Acheter en sécurité ↗", "button button-primary button-buy");
    if (buy) actions.append(buy);
    else actions.append(makeElement("span", "button button-disabled", "Annonce indisponible"));
  }
  body.append(actions);
  card.append(body);
  return card;
}

function render() {
  const query = text(elements.search.value).toLocaleLowerCase("fr");
  const available = pcs.filter((pc) => normalizeStatus(pc.statut) === "en ligne")
    .filter((pc) => !query || [pc.titre, pc.specs, pc.description].join(" ").toLocaleLowerCase("fr").includes(query));
  const sort = elements.sort.value;
  available.sort((first, second) => {
    if (sort === "price-asc" || sort === "price-desc") {
      const difference = Number(first.prix) - Number(second.prix);
      if (Number.isFinite(difference) && difference !== 0) return sort === "price-asc" ? difference : -difference;
    }
    return (parseDate(second.maj_le)?.getTime() || 0) - (parseDate(first.maj_le)?.getTime() || 0);
  });
  const sold = pcs.filter((pc) => normalizeStatus(pc.statut) === "vendu");

  elements.available.replaceChildren(...available.map((pc) => makeCard(pc)));
  elements.sold.replaceChildren(...sold.map((pc) => makeCard(pc, true)));
  elements.availableCount.textContent = `${available.length} ${available.length > 1 ? "configurations" : "configuration"}`;
  elements.soldCount.textContent = `${sold.length} montage${sold.length > 1 ? "s" : ""}`;
  elements.availableEmpty.hidden = available.length > 0;
  elements.soldEmpty.hidden = sold.length > 0;
}

function addSpecRows(container, specs) {
  const validSpecs = specs.filter(({ label, value }) => label && value);
  if (!validSpecs.length) return;
  const grid = makeElement("dl", "detail-specs");
  validSpecs.forEach(({ label, value }) => {
    grid.append(makeElement("dt", "", label), makeElement("dd", "", value));
  });
  container.append(grid);
}

function openDetails(pc) {
  lastFocusedElement = document.activeElement;
  elements.dialogContent.replaceChildren();
  const isSold = normalizeStatus(pc.statut) === "vendu";
  const isAvailable = normalizeStatus(pc.statut) === "en ligne";
  const layout = makeElement("div", "detail-layout");
  const gallery = makeElement("section", "detail-gallery");
  gallery.setAttribute("aria-label", "Galerie de photos");
  const images = parseGallery(pc);
  let currentIndex = 0;
  const mainImage = document.createElement("img");
  mainImage.className = "detail-main-image";
  mainImage.alt = `Photo de ${pc.titre || "ce PC"}`;
  setImage(mainImage, images[0]);
  gallery.append(mainImage);

  if (images.length > 1) {
    const controls = makeElement("div", "gallery-controls");
    const previous = makeElement("button", "gallery-arrow", "←");
    const next = makeElement("button", "gallery-arrow", "→");
    previous.type = next.type = "button";
    previous.setAttribute("aria-label", "Photo précédente");
    next.setAttribute("aria-label", "Photo suivante");
    const updateGallery = (index) => {
      currentIndex = (index + images.length) % images.length;
      setImage(mainImage, images[currentIndex]);
      thumbnails.querySelectorAll("button").forEach((button, buttonIndex) => {
        button.setAttribute("aria-current", String(buttonIndex === currentIndex));
      });
    };
    previous.addEventListener("click", () => updateGallery(currentIndex - 1));
    next.addEventListener("click", () => updateGallery(currentIndex + 1));
    controls.append(previous, makeElement("span", "", `${images.length} photos`), next);
    gallery.append(controls);
    const thumbnails = makeElement("div", "gallery-thumbnails");
    images.forEach((url, index) => {
      const button = makeElement("button", "gallery-thumbnail");
      button.type = "button";
      button.setAttribute("aria-label", `Afficher la photo ${index + 1}`);
      button.setAttribute("aria-current", String(index === 0));
      const thumbnail = document.createElement("img");
      thumbnail.loading = "lazy";
      setImage(thumbnail, url);
      button.append(thumbnail);
      button.addEventListener("click", () => updateGallery(index));
      thumbnails.append(button);
    });
    gallery.append(thumbnails);
  }
  layout.append(gallery);

  const info = makeElement("section", "detail-info");
  const badge = makeElement(
    "span",
    `status-badge${isSold ? " badge-sold" : ""}`,
    isSold ? "VENDU" : "Disponible"
  );
  info.append(badge);
  const detailTitle = makeElement("h2", "detail-title", pc.titre || "PC Gamer");
  detailTitle.id = "dialog-title";
  info.append(detailTitle);
  if ((!isSold || config.SHOW_SOLD_PRICES) && formatPrice(pc.prix)) {
    info.append(makeElement("p", "detail-price", formatPrice(pc.prix)));
  }
  if (pc.description) info.append(makeElement("p", "detail-description", pc.description));
  if (pc.commentaire_ai) {
    const commentary = makeElement("p", "detail-commentary", pc.commentaire_ai);
    commentary.prepend(makeElement("strong", "", "Le mot de l’atelier"));
    info.append(commentary);
  }
  const specs = parsePairs(pc.specs);
  if (specs.some(({ label, value }) => label && value)) {
    info.append(makeElement("h3", "detail-subheading", "Caractéristiques"));
    addSpecRows(info, specs);
  }

  const providedFps = parsePairs(pc.fps_estimes).filter(({ label, value }) => label && value);
  const estimatedFps = providedFps.length === 0;
  const fps = providedFps.length ? providedFps : estimateFps(pc.specs);
  if (fps.length) {
    info.append(makeElement("h3", "detail-subheading", "Performances estimées"));
    const fpsList = makeElement("div", "fps-list");
    fps.forEach(({ label, value }, index) => {
      const item = makeElement("div", "fps-item");
      const header = makeElement("div", "fps-header");
      header.append(makeElement("span", "", label || "Jeu"), makeElement("strong", "", value));
      const track = makeElement("div", "fps-track");
      const bar = makeElement("span", "fps-bar");
      const parsed = Number((value.match(/\d+(?:[.,]\d+)?/) || ["0"])[0].replace(",", "."));
      bar.style.width = `${Math.max(8, Math.min(100, parsed / 4))}%`;
      bar.style.setProperty("--bar-delay", `${index * 70}ms`);
      track.append(bar);
      item.append(header, track);
      fpsList.append(item);
    });
    info.append(fpsList);
    const note = estimatedFps
      ? "Fourchettes calculées à titre indicatif pour du 1080p élevé. Ce ne sont pas des mesures de la configuration ; le processeur, les réglages et les mises à jour peuvent fortement modifier les résultats."
      : "Estimations indicatives fournies pour cette annonce ; les résultats varient selon les réglages et les mises à jour des jeux.";
    info.append(makeElement("p", "fps-note", note));
  }

  const detailActions = makeElement("div", "detail-actions");
  if (isAvailable) {
    const buy = makeAnchor(pc.lien, "Acheter en sécurité sur Leboncoin ↗", "button button-primary");
    if (buy) detailActions.append(buy);
    const vinted = makeAnchor(pc.lien_vinted, "Voir sur Vinted ↗", "button button-outline");
    if (vinted) detailActions.append(vinted);
  }
  if (detailActions.childElementCount) info.append(detailActions);
  layout.append(info);
  elements.dialogContent.append(layout);
  elements.dialog.showModal();
  elements.dialog.querySelector(".dialog-close").focus();
}

async function loadRecords() {
  const csvUrl = safeHttpUrl(config.SHEET_CSV_URL);
  if (csvUrl) {
    const response = await fetch(csvUrl, { cache: "no-store" });
    if (!response.ok) throw new Error(`La feuille n'a pas répondu correctement (HTTP ${response.status}).`);
    return parseCsv(await response.text());
  }
  const jsonUrl = safeHttpUrl(config.DATA_JSON_URL);
  if (jsonUrl) {
    const response = await fetch(jsonUrl, { cache: "no-store" });
    if (!response.ok) throw new Error(`Le catalogue distant n'a pas répondu correctement (HTTP ${response.status}).`);
    const data = await response.json();
    if (!Array.isArray(data)) throw new Error("Le catalogue JSON doit contenir une liste d'annonces.");
    return data.map(normalizeRecord);
  }
  document.querySelector("#demo-notice").hidden = false;
  const response = await fetch("./data/demo.json");
  if (!response.ok) throw new Error("Les données de démonstration sont introuvables.");
  const data = await response.json();
  if (!Array.isArray(data)) throw new Error("Le fichier de démonstration n'est pas une liste d'annonces.");
  return data.map(normalizeRecord);
}

function showLoadError(error) {
  const detail = error instanceof TypeError
    ? "Impossible de joindre Google Sheets. Vérifiez que le CSV est publié et accessible."
    : error.message;
  const message = makeElement("p", "data-error", `Impossible de charger les annonces. ${detail}`);
  elements.available.before(message);
  elements.status.textContent = "Le catalogue n'a pas pu être chargé.";
  elements.availableCount.textContent = "Indisponible";
}

fillConfig();
setupContactForm();
elements.search.addEventListener("input", render);
elements.sort.addEventListener("change", render);
document.querySelector(".dialog-close").addEventListener("click", () => elements.dialog.close());
elements.dialog.addEventListener("click", (event) => {
  if (event.target === elements.dialog) elements.dialog.close();
});
elements.dialog.addEventListener("close", () => {
  elements.dialogContent.replaceChildren();
  if (lastFocusedElement instanceof HTMLElement) lastFocusedElement.focus();
});

try {
  pcs = await loadRecords();
  render();
} catch (error) {
  showLoadError(error instanceof Error ? error : new Error("Une erreur inattendue est survenue."));
}
