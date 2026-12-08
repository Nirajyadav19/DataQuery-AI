# CSV Insight - Natural Language to SQL

CSV Insight is a web application that allows users to upload CSV files and ask questions about them in plain English. The application imports the uploaded data into SQLite, sends the database schema and question to a Groq-hosted language model, validates the generated SQL, executes it, and displays the result.

## Features

- Upload up to 10 CSV files in one request
- Import each CSV file into a separate SQLite table
- Ask questions using natural language
- Generate SQLite-compatible SQL with Groq and LangChain
- Validate and restrict queries to a single read-only `SELECT`
- View the generated SQL and returned records in the browser

## Workflow

![CSV Insight workflow](docs/workflow.png)

1. The user uploads one or more CSV files.
2. The FastAPI backend validates the filenames and file-size limits.
3. Pandas reads each CSV file and creates a table in a new SQLite database.
4. The application extracts table and column information from SQLite.
5. LangChain sends the question and schema to the configured Groq model.
6. SQLGlot validates that the response is one read-only `SELECT` statement.
7. SQLite executes the query.
8. The frontend displays the SQL and result table.

## Technology stack

| Area | Technologies |
|---|---|
| Frontend | HTML, CSS, JavaScript |
| Backend | Python, FastAPI |
| Data processing | Pandas |
| Database | SQLite |
| Language model | Groq, LangChain |
| SQL validation | SQLGlot |

## Project structure

```text
data_analysis_agent/
├── app.py                     # Primary FastAPI application
├── requirements.txt           # Python dependencies
├── README.md
├── data/                      # Temporary upload directory
├── database/                  # Generated SQLite databases
├── docs/
│   └── workflow.png
├── sql_agent/
│   ├── create_database.py     # CSV import and table creation
│   ├── data_schema.py         # SQLite schema extraction
│   ├── query_generator.py     # Groq/LangChain SQL generation
│   ├── query_database.py      # SQL execution
│   └── query_validator.py     # SQL parsing and read-only validation
└── static/
    ├── index.html
    ├── app.js
    └── style.css
```

`app.py` is the main application and contains the complete multi-file upload API and frontend setup.

## Requirements

- Python 3.10 or newer
- A Groq API key
- The packages listed in `requirements.txt`

## Getting started

### 1. Clone the repository

```bash
git clone https://github.com/Nirajyadav19/niraj.git
cd niraj/data_analysis_agent
```

### 2. Create and activate a virtual environment

Windows PowerShell:

```powershell
python -m venv venv
.\venv\Scripts\Activate.ps1
```

Windows Command Prompt:

```bat
venv\Scripts\activate.bat
```

macOS/Linux:

```bash
python3 -m venv venv
source venv/bin/activate
```

### 3. Install dependencies

```bash
python -m pip install -r requirements.txt
```

### 4. Configure the Groq API key

Create a `.env` file in the project root:

```dotenv
GROQ_API_KEY=your_groq_api_key
```

The API key is loaded by `sql_agent/query_generator.py`. Keep the `.env` file private and do not commit it to source control.

### 5. Start the application

From the project directory, run:

```bash
uvicorn app:app --reload
```

Open <http://127.0.0.1:8000> for the web interface. Open <http://127.0.0.1:8000/docs> for the FastAPI interactive API documentation.

## Upload behavior

- Accepted file extension: `.csv`
- Maximum files per upload: 10
- Maximum size per file: 50 MB
- Maximum combined upload size: 100 MB
- Each uploaded CSV is imported as a separately named SQLite table
- The original uploaded CSV files are temporary and are removed after the database import
- Generated SQLite databases remain in `database/`

## API endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/` | Serve the CSV Insight web interface |
| `GET` | `/static/{path}` | Serve frontend CSS and JavaScript |
| `POST` | `/upload-csv` | Upload and import one or more CSV files |
| `POST` | `/write-query` | Generate, validate, and execute SQL for a question |

### Upload request

Send a `multipart/form-data` request with one or more files under the `files` field.

```text
POST /upload-csv
Content-Type: multipart/form-data
```

The response contains a `database_name` that must be sent with each question:

```json
{
  "database_name": "dataset_123456789abc"
}
```

### Question request

```json
{
  "question": "Which 10 products have the highest sales?",
  "database_name": "dataset_123456789abc"
}
```

## Example questions

- How many rows are in the customers table?
- Show the top 10 products by sales.
- What is the average order value?
- Which category has the highest revenue?
- List the five customers with the largest total spend.

The exact SQL depends on the table and column names created from the uploaded CSV files.

## Security and limitations

- Generated SQL is checked with SQLGlot and restricted to a single read-only `SELECT`.
- A database name is validated before a query is executed.
- CSV import limits help prevent oversized uploads.
- Do not expose an instance with a real Groq API key or sensitive datasets without adding authentication and deployment hardening.
- A Groq API key and network access are required when asking questions.
- This project is intended for local development and non-sensitive analysis.

## Troubleshooting

### `GROQ_API_KEY` is missing

Confirm that `.env` exists in the project root and contains `GROQ_API_KEY=...`, then restart Uvicorn.

### The frontend does not load

Start the server with `uvicorn app:app --reload` and open <http://127.0.0.1:8000>. If you change the port, use that port instead.

### A CSV cannot be imported

Check that the file has a `.csv` extension, is UTF-8 readable, contains a header row, and contains at least one data row.

## Author

**Niraj Yadav**
