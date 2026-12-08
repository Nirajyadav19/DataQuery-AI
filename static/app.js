const fileInput = document.querySelector("#csv-file");
const filePrompt = document.querySelector("#file-prompt");
const fileName = document.querySelector("#file-name");
const uploadButton = document.querySelector("#upload-button");
const askButton = document.querySelector("#ask-button");
const questionInput = document.querySelector("#question");
const statusMessage = document.querySelector("#status-message");
const datasetInfo = document.querySelector("#dataset-info");
const answerSection = document.querySelector("#answer-section");
const dropzone = document.querySelector("#dropzone");
const selectedFilesPanel = document.querySelector("#selected-files");
const selectedList = document.querySelector("#selected-list");
const selectedCount = document.querySelector("#selected-count");

let selectedFiles = [];
let databaseName = null;

const MAX_FILES = 10;

function setStatus(message, isError = false) {
  statusMessage.textContent = message;
  statusMessage.classList.toggle("error", isError);
  statusMessage.classList.toggle("success", Boolean(message) && !isError);
}

function formatBytes(bytes) {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function renderSelectedFiles() {
  selectedList.replaceChildren();

  selectedFiles.forEach((file) => {
    const item = document.createElement("li");
    item.className = "file-item";

    const icon = document.createElement("span");
    icon.className = "file-type-icon";
    icon.textContent = "CSV";

    const details = document.createElement("span");
    details.className = "file-details";

    const name = document.createElement("strong");
    name.textContent = file.name;

    const size = document.createElement("small");
    size.textContent = formatBytes(file.size);

    details.append(name, size);
    item.append(icon, details);
    selectedList.append(item);
  });

  selectedFilesPanel.hidden = selectedFiles.length === 0;
  selectedCount.textContent = `${selectedFiles.length} file${selectedFiles.length === 1 ? "" : "s"}`;
}

function useSelectedFiles(fileList) {
  const incomingFiles = Array.from(fileList || []);
  const invalidFiles = incomingFiles.filter(
    (file) => !file.name.toLowerCase().endsWith(".csv")
  );

  selectedFiles = incomingFiles.filter(
    (file) => file.name.toLowerCase().endsWith(".csv")
  );

  if (selectedFiles.length > MAX_FILES) {
    selectedFiles = selectedFiles.slice(0, MAX_FILES);
    setStatus(`You can upload up to ${MAX_FILES} CSV files at a time.`, true);
  } else if (invalidFiles.length) {
    setStatus("Only files with the .csv extension are accepted.", true);
  } else {
    setStatus("");
  }

  filePrompt.textContent = selectedFiles.length
    ? `${selectedFiles.length} CSV file${selectedFiles.length === 1 ? "" : "s"} selected`
    : "Choose multiple CSV files";

  fileName.textContent = selectedFiles.length
    ? "Review your files below before uploading"
    : "or drag and drop them here";

  uploadButton.disabled = selectedFiles.length === 0;
  databaseName = null;
  datasetInfo.hidden = true;
  askButton.disabled = true;
  questionInput.disabled = true;
  document.querySelectorAll(".suggestion").forEach((button) => {
    button.disabled = true;
  });
  answerSection.hidden = true;
  renderSelectedFiles();
}

fileInput.addEventListener("change", () => {
  useSelectedFiles(fileInput.files);
});

for (const eventName of ["dragenter", "dragover"]) {
  dropzone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropzone.classList.add("drag-over");
  });
}

for (const eventName of ["dragleave", "drop"]) {
  dropzone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropzone.classList.remove("drag-over");
  });
}

dropzone.addEventListener("drop", (event) => {
  useSelectedFiles(event.dataTransfer.files);
});

uploadButton.addEventListener("click", async () => {
  if (!selectedFiles.length) return;

  uploadButton.disabled = true;
  setStatus("Uploading your files and creating a database…");

  try {
    const formData = new FormData();
    selectedFiles.forEach((file) => formData.append("files", file));

    const response = await fetch("/upload-csv", {
      method: "POST",
      body: formData,
    });

    const payload = await response.json();
    if (!response.ok) {
      throw new Error(payload.detail || "The CSV files could not be uploaded.");
    }

    databaseName = payload.database_name;

    const fileSummary = payload.files.map((file) => file.filename).join("\n");

    datasetInfo.replaceChildren();

    const heading = document.createElement("strong");
    heading.textContent = `${payload.total_files} files uploaded successfully`;

    const summary = document.createElement("span");
    summary.textContent = `${payload.total_rows.toLocaleString()} total rows · Database: ${databaseName}`;

    const paths = document.createElement("small");
    paths.textContent = fileSummary;

    datasetInfo.append(heading, summary, paths);
    datasetInfo.hidden = false;

    askButton.disabled = false;
    questionInput.disabled = false;
    document.querySelectorAll(".suggestion").forEach((button) => {
      button.disabled = false;
    });

    setStatus("Your CSV files are saved. You can now ask a question.");
  } catch (error) {
    setStatus(error.message, true);
  } finally {
    uploadButton.disabled = selectedFiles.length === 0;
  }
});

function renderResults(columns, rows) {
  const tableWrap = document.querySelector("#table-wrap");
  tableWrap.replaceChildren();

  if (!columns || !columns.length) {
    const empty = document.createElement("p");
    empty.className = "empty-result";
    empty.textContent = "The query returned no columns.";
    tableWrap.append(empty);
    return;
  }

  const table = document.createElement("table");
  const head = document.createElement("thead");
  const headerRow = document.createElement("tr");

  columns.forEach((column) => {
    const cell = document.createElement("th");
    cell.textContent = column;
    headerRow.append(cell);
  });

  head.append(headerRow);
  table.append(head);

  const body = document.createElement("tbody");
  rows.forEach((row) => {
    const rowElement = document.createElement("tr");
    columns.forEach((column) => {
      const cell = document.createElement("td");
      const value = row[column];
      cell.textContent = value === null || value === undefined ? "—" : String(value);
      rowElement.append(cell);
    });
    body.append(rowElement);
  });

  table.append(body);
  tableWrap.append(table);

  if (rows.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty-result";
    empty.textContent = "The query ran successfully but returned no rows.";
    tableWrap.append(empty);
  }
}

async function askQuestion() {
  const question = questionInput.value.trim();

  if (!question || !databaseName) {
    setStatus("Upload your CSV files and enter a question first.", true);
    return;
  }

  askButton.disabled = true;
  setStatus("Generating and running your SQL query…");
  answerSection.hidden = true;

  try {
    const response = await fetch("/write-query", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question, database_name: databaseName }),
    });

    const payload = await response.json();
    if (!response.ok) {
      throw new Error(payload.detail || "The question could not be answered.");
    }

    document.querySelector("#query-output").textContent = payload.query;
    renderResults(payload.columns || [], payload.result || []);

    const resultRows = payload.result || [];
    document.querySelector("#data-tag").textContent = payload.truncated
      ? "FIRST 500 ROWS"
      : `${resultRows.length} ROWS`;

    document.querySelector("#result-count").textContent = payload.truncated
      ? "Showing the first 500 rows"
      : `${resultRows.length} result${resultRows.length === 1 ? "" : "s"}`;

    answerSection.hidden = false;
    setStatus("Your query and results are ready.");
  } catch (error) {
    setStatus(error.message, true);
  } finally {
    askButton.disabled = false;
  }
}

askButton.addEventListener("click", askQuestion);

questionInput.addEventListener("keydown", (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
    askQuestion();
  }
});

document.querySelectorAll(".suggestion").forEach((button) => {
  button.addEventListener("click", () => {
    questionInput.value = button.textContent;
    questionInput.focus();
  });
});
