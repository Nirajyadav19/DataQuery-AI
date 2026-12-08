import sqlite3
import pandas as pd
import json

def query_result(query: str, database_name: str):

    db_path = f"database/{database_name}.db"

    try:
        with sqlite3.connect(db_path) as conn:

            result = pd.read_sql_query(
                query,
                conn
            )

            json_result = result.to_json(
                orient="records"
            )

            data = json.loads(json_result)

            return data

    except Exception as e:
        return {"error": str(e)}