
import sqlite3


def get_database_schema(db_path):

    # 1. Connect to SQLite database
    conn = sqlite3.connect(db_path)

    cursor = conn.cursor()

    schema = {}

    try:

        # 2. Retrieve all table names
        cursor.execute("""
            SELECT name
            FROM sqlite_master
            WHERE type = 'table'
            AND name NOT LIKE 'sqlite_%'
        """)

        tables = cursor.fetchall()

        # 3. Iterate through every table
        for (table_name,) in tables:

            # 4. Retrieve column information
            cursor.execute(
                f'PRAGMA table_info("{table_name}")'
            )

            columns = cursor.fetchall()

            # 5. Store column details
            column_details = [
                {
                    "column": col[1],
                    "type": col[2],
                    "primary_key": bool(col[5])
                }
                for col in columns
            ]

            # 6. Retrieve foreign key information
            cursor.execute(
                f'PRAGMA foreign_key_list("{table_name}")'
            )

            foreign_keys = cursor.fetchall()

            # 7. Store foreign key details
            foreign_key_details = [
                {
                    "column": fk[3],
                    "references_table": fk[2],
                    "references_column": fk[4]
                }
                for fk in foreign_keys
            ]

            # 8. Store complete table schema
            schema[table_name] = {
                "columns": column_details,
                "foreign_keys": foreign_key_details
            }

    finally:

        # 9. Close database connection
        conn.close()

    # 10. Return complete schema
    return schema

