from flask import Flask, render_template, request, jsonify, send_from_directory
from sklearn.ensemble import IsolationForest
import pandas as pd
import numpy as np
from io import BytesIO
from pathlib import Path

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 16 * 1024 * 1024
DATA_DIR = Path(__file__).parent / "data"
ALLOWED_EXTENSIONS = {".csv"}

@app.get("/")
def index():
    return render_template("index.html")

@app.get("/api/examples")
def examples():
    result = []
    for path in sorted(DATA_DIR.glob("*.csv")):
        result.append({"name": path.stem.replace("_", " ").title(), "file": path.name})
    return jsonify(result)

@app.post("/api/detect")
def detect():
    try:
        contamination = float(request.form.get("contamination", "0.05"))
        n_estimators = int(request.form.get("n_estimators", "200"))
        if not 0.001 <= contamination <= 0.5:
            return jsonify(error="Contamination must be between 0.001 and 0.5."), 400
        if not 50 <= n_estimators <= 1000:
            return jsonify(error="Number of estimators must be between 50 and 1000."), 400

        if "file" in request.files and request.files["file"].filename:
            upload = request.files["file"]
            if Path(upload.filename).suffix.lower() not in ALLOWED_EXTENSIONS:
                return jsonify(error="Please upload a .csv file."), 400
            df = pd.read_csv(upload)
            dataset_name = upload.filename
        elif request.form.get("example"):
            filename = Path(request.form["example"]).name
            path = DATA_DIR / filename
            if not path.exists() or path.suffix.lower() != ".csv":
                return jsonify(error="The selected example dataset was not found."), 404
            df = pd.read_csv(path)
            dataset_name = filename
        else:
            return jsonify(error="Upload a CSV file or choose an example dataset."), 400

        if df.empty or len(df) < 10:
            return jsonify(error="Dataset must contain at least 10 rows."), 400
        numeric = df.select_dtypes(include=[np.number]).replace([np.inf, -np.inf], np.nan)
        numeric = numeric.dropna(axis=1, how="all")
        if numeric.shape[1] < 2:
            return jsonify(error="Please provide at least two numeric columns."), 400

        # Use rows with complete values in selected numeric columns; report dropped rows.
        numeric = numeric.dropna(axis=0, how="any")
        if len(numeric) < 10:
            return jsonify(error="At least 10 complete numeric rows are required."), 400
        if numeric.shape[1] > 30:
            numeric = numeric.iloc[:, :30]

        model = IsolationForest(
            n_estimators=n_estimators,
            contamination=contamination,
            random_state=42,
            n_jobs=-1
        )
        labels = model.fit_predict(numeric)
        raw_scores = -model.score_samples(numeric)  # Higher means more anomalous.
        score_min, score_max = float(raw_scores.min()), float(raw_scores.max())
        normalized = ((raw_scores - score_min) / (score_max - score_min) * 100
                      if score_max > score_min else np.zeros_like(raw_scores))
        result = numeric.copy()
        result["anomaly_label"] = np.where(labels == -1, "Anomaly", "Normal")
        result["anomaly_score"] = np.round(normalized, 2)

        x_col = request.form.get("x_feature")
        y_col = request.form.get("y_feature")
        columns = list(numeric.columns)
        if x_col not in columns: x_col = columns[0]
        if y_col not in columns or y_col == x_col:
            y_col = columns[1] if len(columns) > 1 else columns[0]

        points = []
        for idx, (_, row) in enumerate(numeric.iterrows()):
            points.append({
                "x": float(row[x_col]), "y": float(row[y_col]),
                "label": "Anomaly" if labels[idx] == -1 else "Normal",
                "score": float(normalized[idx]), "row": int(idx + 1)
            })

        preview = []
        for idx in range(min(100, len(result))):
            row = result.iloc[idx]
            item = {col: (float(row[col]) if pd.notna(row[col]) else None) for col in numeric.columns}
            item.update({"anomaly_label": row["anomaly_label"], "anomaly_score": float(row["anomaly_score"])})
            preview.append(item)

        anomaly_count = int((labels == -1).sum())
        return jsonify({
            "dataset": dataset_name, "rows_analyzed": len(numeric),
            "rows_dropped": int(len(df) - len(numeric)), "features": columns,
            "x_feature": x_col, "y_feature": y_col, "anomaly_count": anomaly_count,
            "normal_count": int(len(labels) - anomaly_count),
            "anomaly_percent": round(anomaly_count / len(labels) * 100, 2),
            "points": points, "preview": preview,
            "score_mean": round(float(np.mean(normalized)), 2),
            "score_threshold": round(float(np.percentile(normalized, 100 * (1-contamination))), 2)
        })
    except pd.errors.EmptyDataError:
        return jsonify(error="The uploaded CSV file is empty."), 400
    except Exception as exc:
        return jsonify(error=f"Could not process dataset: {str(exc)}"), 400

@app.get("/health")
def health():
    return jsonify(status="ok")

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=True)
