# Sentinel — Interactive Isolation Forest Anomaly Detection

A full-stack anomaly detection web app built with **Flask**, **scikit-learn Isolation Forest**, **Pandas**, and **Plotly.js**. Upload a CSV or choose an included sample dataset, tune model parameters, and inspect detected outliers interactively.

## Features

- CSV upload (up to 16 MB) and two ready-to-use example datasets.
- Isolation Forest model with configurable contamination and estimator count.
- Interactive Plotly scatter plot; normal records and anomalies use distinct colors.
- Hover details include row number and anomaly score.
- Score distribution histogram, summary metrics, and a 100-row data preview.
- Feature selectors let you choose the scatter plot axes.
- Parameter changes automatically rerun the model without refreshing the page.
- Data is processed in memory; uploaded files are not saved by the application.

## Project structure

```text
isolation_forest_anomaly_detector/
├── app.py
├── requirements.txt
├── Procfile
├── render.yaml
├── README.md
├── data/
│   ├── customer_behavior.csv
│   └── network_traffic.csv
├── templates/
│   └── index.html
└── static/
    ├── app.js
    └── style.css
```

## Requirements

- Python 3.10 or newer
- pip
- Internet connection for the Plotly.js CDN and Google Fonts (the Flask/model backend runs locally)

## Run locally

### 1. Extract and open the project

```bash
cd isolation_forest_anomaly_detector
```

### 2. Create a virtual environment

Windows PowerShell:
```powershell
py -m venv .venv
.venv\\Scripts\\Activate.ps1
```

Windows Command Prompt:
```bat
py -m venv .venv
.venv\\Scripts\\activate
```

macOS / Linux:
```bash
python3 -m venv .venv
source .venv/bin/activate
```

### 3. Install dependencies

```bash
python -m pip install --upgrade pip
pip install -r requirements.txt
```

### 4. Start the Flask server

```bash
python app.py
```

Open **http://127.0.0.1:5000** in your browser.

## Try the example datasets

1. Choose **Customer Behavior** or **Network Traffic** from the dataset selector.
2. The first analysis runs automatically.
3. Adjust **Contamination** to change the expected proportion of outliers.
4. Adjust **Number of estimators** to change the size of the forest.
5. Select different numeric features for the X and Y axes.
6. Hover over chart points to inspect the row and anomaly score.

## Upload your own CSV

- Include at least 10 rows and at least 2 numeric columns.
- Numeric columns are used by the model. Non-numeric columns are ignored.
- Rows with missing values in the numeric feature columns are excluded from training.
- The first 30 numeric columns are used if a file contains more than 30.
- The first 100 analyzed records appear in the inspection table.
- CSV files must be 16 MB or smaller.

**Score interpretation:** the app transforms scikit-learn's `score_samples` output into a 0–100 relative anomaly score. A higher score means a record is more unusual within the uploaded dataset. The score is useful for ranking records; it is not a probability.

## API

### `GET /api/examples`

Returns the available sample CSV files.

### `POST /api/detect`

Accepts `multipart/form-data` fields:

| Field | Description |
|---|---|
| `file` | Optional uploaded CSV |
| `example` | Optional sample filename (for example `customer_behavior.csv`) |
| `contamination` | Float from 0.001 to 0.5 |
| `n_estimators` | Integer from 50 to 1000 |
| `x_feature` | Optional numeric feature for X axis |
| `y_feature` | Optional numeric feature for Y axis |

Returns row counts, feature names, anomaly labels, anomaly scores, plot points, and a table preview.

### `GET /health`

Health check endpoint for hosting platforms.

## Deploy to Render

1. Push the extracted project folder to a GitHub repository.
2. Sign in to [Render](https://render.com/) and choose **New → Web Service**.
3. Connect the repository.
4. Render detects `render.yaml`. Confirm:
   - Build command: `pip install -r requirements.txt`
   - Start command: `gunicorn app:app`
5. Create the service and wait for the deployment to finish.
6. Open the generated `onrender.com` URL.

The included `Procfile` also supports platforms that use Procfile-based deployment.

## Model notes

Isolation Forest isolates observations using randomly selected features and split values. Unusual points tend to require fewer splits to isolate. The estimator returns `-1` for anomalies and `1` for normal observations. The `contamination` setting controls the expected outlier fraction used to establish the decision threshold.

## Troubleshooting

- **`python` is not recognized on Windows:** install Python and enable “Add Python to PATH”, or use `py`.
- **ModuleNotFoundError:** activate the virtual environment and run `pip install -r requirements.txt`.
- **Port 5000 is busy:** stop the other process using port 5000, or change the port in the final `app.run(...)` line.
- **No numeric columns:** upload a CSV with at least two numeric feature columns.
- **Charts are blank:** check your internet connection because Plotly.js is loaded from its CDN.

## Responsible use

Anomaly flags are indicators for human review, not proof of fraud, attack, or defective quality. Validate flagged records with domain knowledge before acting on them.
