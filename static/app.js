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

const MAX_FILES = 20;
const MAX_FILE_SIZE = 30 * 1024 * 1024;
const MAX_TOTAL_SIZE = 30 * 1024 * 1024;

const ALLOWED_EXTENSIONS = [".csv", ".xlsx", ".xls"];

function getExtension(filename) {
  return filename.substring(filename.lastIndexOf(".")).toLowerCase();
}

function getFileType(filename) {
  const extension = getExtension(filename);

  if (extension === ".csv") return "CSV";
  if (extension === ".xlsx") return "XLSX";
  if (extension === ".xls") return "XLS";

  return "FILE";
}

function setStatus(message, isError = false) {
  statusMessage.textContent = message;
  statusMessage.classList.toggle("error", isError);
  statusMessage.classList.toggle(
    "success",
    Boolean(message) && !isError
  );
}

function formatBytes(bytes) {
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(0)} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function resetDataset() {
  databaseName = null;

  datasetInfo.hidden = true;
  askButton.disabled = true;
  questionInput.disabled = true;
  answerSection.hidden = true;

  document.querySelectorAll(".suggestion").forEach((button) => {
    button.disabled = true;
  });
}

function renderSelectedFiles() {
  selectedList.replaceChildren();

  selectedFiles.forEach((file) => {
    const item = document.createElement("li");
    item.className = "file-item";

    const icon = document.createElement("span");
    icon.className = "file-type-icon";
    icon.textContent = getFileType(file.name);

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

  selectedCount.textContent =
    `${selectedFiles.length} file${selectedFiles.length === 1 ? "" : "s"}`;
}

function useSelectedFiles(fileList) {
  const incomingFiles = Array.from(fileList || []);

  selectedFiles = [];
  resetDataset();

  if (!incomingFiles.length) {
    filePrompt.textContent = "Choose CSV or Excel files";
    fileName.textContent = "or drag and drop them here";
    uploadButton.disabled = true;
    renderSelectedFiles();
    return;
  }

  const invalidFiles = incomingFiles.filter((file) => {
    return !ALLOWED_EXTENSIONS.includes(getExtension(file.name));
  });

  if (invalidFiles.length) {
    setStatus(
      `Unsupported file format: ${invalidFiles.map(f => f.name).join(", ")}`,
      true
    );
    uploadButton.disabled = true;
    renderSelectedFiles();
    return;
  }

  if (incomingFiles.length > MAX_FILES) {
    setStatus(`You can upload a maximum of ${MAX_FILES} files.`, true);
    uploadButton.disabled = true;
    renderSelectedFiles();
    return;
  }

  const oversizedFile = incomingFiles.find(
    (file) => file.size > MAX_FILE_SIZE
  );

  if (oversizedFile) {
    setStatus(
      `${oversizedFile.name} exceeds the 30 MB per-file limit.`,
      true
    );
    uploadButton.disabled = true;
    renderSelectedFiles();
    return;
  }

  const totalSize = incomingFiles.reduce(
    (total, file) => total + file.size,
    0
  );

  if (totalSize > MAX_TOTAL_SIZE) {
    setStatus("Combined upload size cannot exceed 30 MB.", true);
    uploadButton.disabled = true;
    renderSelectedFiles();
    return;
  }

  selectedFiles = incomingFiles;

  const csvCount = selectedFiles.filter(
    file => getExtension(file.name) === ".csv"
  ).length;

  const excelCount = selectedFiles.length - csvCount;

  filePrompt.textContent =
    `${selectedFiles.length} file${selectedFiles.length === 1 ? "" : "s"} selected`;

  fileName.textContent =
    `${csvCount} CSV and ${excelCount} Excel file${excelCount === 1 ? "" : "s"}`;

  uploadButton.disabled = false;

  setStatus("");
  renderSelectedFiles();
}

// File selection
fileInput.addEventListener("change", () => {
  useSelectedFiles(fileInput.files);
});

// Drag and drop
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

// Upload files
uploadButton.addEventListener("click", async () => {
  if (!selectedFiles.length) return;

  uploadButton.disabled = true;
  setStatus("Uploading files and creating your database...");

  try {
    const formData = new FormData();

    selectedFiles.forEach((file) => {
      formData.append("files", file);
    });

    const response = await fetch("/upload-files", {
      method: "POST",
      body: formData,
    });

    const payload = await response.json();

    if (!response.ok) {
      throw new Error(
        payload.detail || "The files could not be uploaded."
      );
    }

    databaseName = payload.database_name;

    // Support the new backend response structure
    const importResults = payload.results || [];

    const importedFiles = importResults.flatMap(
      result => result.files || []
    );

    const totalRows = importResults.reduce(
      (total, result) => total + (result.total_rows || 0),
      0
    );

    // Display dataset information
    datasetInfo.replaceChildren();

    const heading = document.createElement("strong");
    heading.textContent =
      `${payload.total_files} files uploaded successfully`;

    const summary = document.createElement("span");
    summary.textContent =
      `${totalRows.toLocaleString()} total rows · Database: ${databaseName}`;

    const fileDetails = document.createElement("div");
    fileDetails.className = "uploaded-file-details";

    importedFiles.forEach((file) => {
      const fileItem = document.createElement("small");

      const sheetInfo = file.sheet_name
        ? ` | Sheet: ${file.sheet_name}`
        : "";

      fileItem.textContent =
        `${file.filename} → ${file.table_name} (${file.row_count} rows)${sheetInfo}`;

      fileDetails.append(fileItem);
    });

    datasetInfo.append(heading, summary, fileDetails);
    datasetInfo.hidden = false;

    // Enable SQL question functionality
    askButton.disabled = false;
    questionInput.disabled = false;

    document.querySelectorAll(".suggestion").forEach((button) => {
      button.disabled = false;
    });

    answerSection.hidden = true;

    setStatus(
      "Your files are imported successfully. You can now ask questions."
    );

  } catch (error) {
    setStatus(error.message, true);

  } finally {
    uploadButton.disabled = selectedFiles.length === 0;
  }
});

// Display SQL query results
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

      cell.textContent =
        value === null || value === undefined
          ? "—"
          : String(value);

      rowElement.append(cell);
    });

    body.append(rowElement);
  });

  table.append(body);
  tableWrap.append(table);

  if (rows.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty-result";
    empty.textContent =
      "The query ran successfully but returned no rows.";

    tableWrap.append(empty);
  }
}

// Ask natural language questions
async function askQuestion() {
  const question = questionInput.value.trim();

  if (!question || !databaseName) {
    setStatus(
      "Upload your files and enter a question first.",
      true
    );
    return;
  }

  askButton.disabled = true;

  setStatus("Generating and running your SQL query...");
  answerSection.hidden = true;

  try {
    const response = await fetch("/write-query", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        question,
        database_name: databaseName,
      }),
    });

    const payload = await response.json();

    if (!response.ok) {
      throw new Error(
        payload.detail || "The question could not be answered."
      );
    }

    document.querySelector("#query-output").textContent =
      payload.query;

    const resultRows = payload.result || [];

    renderResults(
      payload.columns || [],
      resultRows
    );

    document.querySelector("#data-tag").textContent =
      payload.truncated
        ? "FIRST 500 ROWS"
        : `${resultRows.length} ROWS`;

    document.querySelector("#result-count").textContent =
      payload.truncated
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

// Keyboard shortcut: Ctrl + Enter
questionInput.addEventListener("keydown", (event) => {
  if (
    (event.ctrlKey || event.metaKey) &&
    event.key === "Enter"
  ) {
    askQuestion();
  }
});

// Suggested questions
document.querySelectorAll(".suggestion").forEach((button) => {
  button.addEventListener("click", () => {
    questionInput.value = button.textContent;
    questionInput.focus();
  });
});
