const ANNOUNCEMENTS_SHEET = "Annonces";
const LOGS_SHEET = "Logs";
const ANNOUNCEMENT_HEADERS = [
  "id", "titre", "prix", "lien", "lien_vinted", "statut",
  "specs", "image_url", "galerie_urls", "fps_estimes", "description", "maj_le"
];
const LOG_HEADERS = ["message_id"];
const GITHUB_API = "https://api.github.com";

function setupSheets() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  ensureSheet_(spreadsheet, ANNOUNCEMENTS_SHEET, ANNOUNCEMENT_HEADERS);
  ensureSheet_(spreadsheet, LOGS_SHEET, LOG_HEADERS);
}

function ensureSheet_(spreadsheet, name, headers) {
  let sheet = spreadsheet.getSheetByName(name);
  if (!sheet) sheet = spreadsheet.insertSheet(name);
  if (sheet.getLastRow() === 0 || !sheet.getRange(1, 1).getValue()) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
  }
}

function syncLeboncoinEmails() {
  setupSheets();
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const announcementSheet = spreadsheet.getSheetByName(ANNOUNCEMENTS_SHEET);
  const logSheet = spreadsheet.getSheetByName(LOGS_SHEET);
  const processedIds = readProcessedIds_(logSheet);
  const query = "from:no.reply@leboncoin.fr newer_than:14d";
  const threads = [];
  const pageSize = 100;
  for (let start = 0; ; start += pageSize) {
    const page = GmailApp.search(query, start, pageSize);
    threads.push.apply(threads, page);
    if (page.length < pageSize) break;
  }
  const messages = threads.reduce(function (all, thread) {
    return all.concat(thread.getMessages());
  }, [])
    .filter(function (message) {
      return !processedIds.has(message.getId());
    })
    .sort(function (first, second) {
      return first.getDate().getTime() - second.getDate().getTime();
    });

  messages.forEach(function (message) {
    try {
      const event = parseLeboncoinMessage_(message);
      if (event) applyEvent_(announcementSheet, event, message.getDate());
      logSheet.appendRow([message.getId()]);
      processedIds.add(message.getId());
    } catch (error) {
      console.error("Échec du traitement du message " + message.getId() + " : " + error);
    }
  });
}

function readProcessedIds_(sheet) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return new Set();
  return new Set(sheet.getRange(2, 1, lastRow - 1, 1).getDisplayValues()
    .map(function (row) { return row[0]; })
    .filter(String));
}

function normalizeText_(value) {
  return String(value || "")
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeTitle_(value) {
  return normalizeText_(value).toLocaleLowerCase();
}

function parseLeboncoinMessage_(message) {
  const subject = normalizeText_(message.getSubject());
  const body = normalizeText_(message.getPlainBody());
  let match = subject.match(/^La modification de votre annonce\s+["“](.+?)["”]\s+est en ligne[.!]?$/i);
  if (match) return listingEvent_(match[1], body);

  match = subject.match(/^Votre annonce\s+["“](.+?)["”]\s+est en ligne[.!]?$/i);
  if (match) return listingEvent_(match[1], body);

  match = subject.match(/^(.+?)\s+s['’]est vendu,\s*confirmez sa disponibilité\s*!?$/i);
  if (match) {
    return { type: "sold", title: normalizeText_(match[1]) };
  }

  if (/suppression de vos annonces/i.test(subject)) {
    const deleted = [];
    const deletionPattern = /Votre annonce\s+(.+?)\s+a bien été supprimée du site leboncoin\.fr/gi;
    let deletion;
    while ((deletion = deletionPattern.exec(body)) !== null) {
      deleted.push(normalizeText_(deletion[1]));
    }
    if (deleted.length) return { type: "deleted", titles: deleted };
  }
  return null;
}

function listingEvent_(title, body) {
  const urlMatch = body.match(/https:\/\/www\.leboncoin\.fr\/ad\/[^\s"'<>]+/i);
  const url = urlMatch ? urlMatch[0].replace(/[),.;]+$/, "") : "";
  const idMatch = url.match(/\/(\d+)\/?(?:[?#].*)?$/);
  const priceMatch = body.match(/(\d[\d\s.,]*)\s*€/);
  return {
    type: "listing",
    title: normalizeText_(title),
    id: idMatch ? idMatch[1] : "",
    url: url,
    price: priceMatch ? parseEuroPrice_(priceMatch[1]) : ""
  };
}

function parseEuroPrice_(rawPrice) {
  let value = String(rawPrice).replace(/\s/g, "");
  if (value.indexOf(",") >= 0) {
    value = value.replace(/\./g, "").replace(",", ".");
  } else if (/^\d{1,3}(?:\.\d{3})+$/.test(value)) {
    value = value.replace(/\./g, "");
  }
  const price = Number(value);
  return Number.isFinite(price) ? price : "";
}

function getHeaderMap_(sheet) {
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getDisplayValues()[0];
  return headers.reduce(function (map, header, index) {
    map[header] = index + 1;
    return map;
  }, {});
}

function findAnnouncementRow_(sheet, headerMap, id, title) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return 0;
  const idColumn = headerMap.id;
  const titleColumn = headerMap.titre;
  const values = sheet.getRange(2, 1, lastRow - 1, sheet.getLastColumn()).getValues();
  if (id) {
    for (let index = 0; index < values.length; index += 1) {
      if (String(values[index][idColumn - 1]).trim() === String(id)) return index + 2;
    }
  }
  const normalizedTitle = normalizeTitle_(title);
  if (!normalizedTitle) return 0;
  for (let index = 0; index < values.length; index += 1) {
    if (normalizeTitle_(values[index][titleColumn - 1]) === normalizedTitle) return index + 2;
  }
  return 0;
}

function applyEvent_(sheet, event, messageDate) {
  const headerMap = getHeaderMap_(sheet);
  const targets = event.type === "deleted" ? event.titles : [event.title];
  targets.forEach(function (title) {
    const row = findAnnouncementRow_(sheet, headerMap, event.id || "", title);
    if (event.type === "listing") {
      const targetRow = row || sheet.getLastRow() + 1;
      if (!row) {
        sheet.getRange(targetRow, 1, 1, ANNOUNCEMENT_HEADERS.length)
          .setValues([ANNOUNCEMENT_HEADERS.map(function () { return ""; })]);
      }
      setIfPresent_(sheet, targetRow, headerMap, "id", event.id);
      setIfPresent_(sheet, targetRow, headerMap, "titre", event.title);
      setIfPresent_(sheet, targetRow, headerMap, "prix", event.price);
      setIfPresent_(sheet, targetRow, headerMap, "lien", event.url);
      setIfPresent_(sheet, targetRow, headerMap, "statut", "En ligne");
      setIfPresent_(sheet, targetRow, headerMap, "maj_le", messageDate);
      return;
    }
    if (!row) return;
    const currentStatus = String(sheet.getRange(row, headerMap.statut).getDisplayValue()).trim();
    if (event.type === "deleted" && currentStatus === "Vendu") return;
    setIfPresent_(sheet, row, headerMap, "statut", event.type === "sold" ? "Vendu" : "Supprimé");
    setIfPresent_(sheet, row, headerMap, "maj_le", messageDate);
  });
}

function setIfPresent_(sheet, row, headerMap, field, value) {
  if (headerMap[field] && value !== "") sheet.getRange(row, headerMap[field]).setValue(value);
}

/**
 * Optional export. Set GITHUB_TOKEN, GITHUB_OWNER, GITHUB_REPO and GITHUB_PATH
 * in Apps Script > Project Settings > Script Properties before running.
 */
function pushToGitHubJson() {
  const properties = PropertiesService.getScriptProperties();
  const token = properties.getProperty("GITHUB_TOKEN");
  const owner = properties.getProperty("GITHUB_OWNER");
  const repo = properties.getProperty("GITHUB_REPO");
  const path = properties.getProperty("GITHUB_PATH") || "data/annonces.json";
  if (!token || !owner || !repo) {
    throw new Error("Renseignez GITHUB_TOKEN, GITHUB_OWNER et GITHUB_REPO dans les propriétés du script.");
  }

  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ANNOUNCEMENTS_SHEET);
  if (!sheet) throw new Error("L'onglet Annonces est introuvable. Exécutez setupSheets() d'abord.");
  const rows = sheet.getDataRange().getDisplayValues();
  const headers = rows.shift();
  const announcements = rows.filter(function (row) {
    return row.some(function (cell) { return cell !== ""; });
  }).map(function (row) {
    return headers.reduce(function (record, header, index) {
      record[header] = row[index] || "";
      return record;
    }, {});
  });
  const content = JSON.stringify(announcements, null, 2) + "\n";
  const encodedPath = path.split("/").map(encodeURIComponent).join("/");
  const apiUrl = GITHUB_API + "/repos/" + encodeURIComponent(owner) + "/" +
    encodeURIComponent(repo) + "/contents/" + encodedPath;
  const authHeaders = {
    Authorization: "Bearer " + token,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28"
  };
  const existing = UrlFetchApp.fetch(apiUrl, {
    method: "get",
    headers: authHeaders,
    muteHttpExceptions: true
  });
  let sha = "";
  if (existing.getResponseCode() === 200) {
    sha = JSON.parse(existing.getContentText()).sha;
  } else if (existing.getResponseCode() !== 404) {
    throw new Error("Lecture GitHub impossible (HTTP " + existing.getResponseCode() + ").");
  }

  const payload = {
    message: "Mettre à jour le catalogue des annonces",
    content: Utilities.base64Encode(Utilities.newBlob(content).getBytes()),
    branch: properties.getProperty("GITHUB_BRANCH") || "main"
  };
  if (sha) payload.sha = sha;
  const result = UrlFetchApp.fetch(apiUrl, {
    method: "put",
    contentType: "application/json",
    headers: authHeaders,
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  });
  if (result.getResponseCode() < 200 || result.getResponseCode() >= 300) {
    throw new Error("Écriture GitHub impossible (HTTP " + result.getResponseCode() + ") : " +
      result.getContentText());
  }
}
