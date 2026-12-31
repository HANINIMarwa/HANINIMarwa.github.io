// Written from each repository's README. Keep both in sync.
export const projects = [
  {
    name: 'StreamPulse',
    url: 'https://github.com/HANINIMarwa/StreamPulse',
    description:
      'A data pipeline for a fictional video-streaming platform. Every hour, Airflow moves new rows from PostgreSQL to a data lake, then to Snowflake. dbt tests the data and builds the tables behind a Power BI dashboard. All data is synthetic.',
    tools: 'PostgreSQL, Airflow, Snowflake, dbt, Power\u00a0BI, Docker',
  },
  {
    name: 'Banking Lakehouse',
    url: 'https://github.com/HANINIMarwa/banking-lakehouse',
    description:
      'A Databricks pipeline that finds bank clients at risk of leaving, and groups of clients linked by transfers. Data goes through bronze, silver and gold layers, and each alert comes with its reason. All data is synthetic.',
    tools: 'Databricks, PySpark, Delta Lake, MLflow, NetworkX',
  },
  {
    name: 'Cyber Threat Observatory',
    url: 'https://github.com/HANINIMarwa/cyber-threat-observatory',
    description:
      'Collects public data about cyber threats every day, to help small businesses in Morocco follow them. Threats are sorted by type and shown in a dashboard, an API and PDF reports. Built during my internship at CMRPI.',
    tools: 'Python, Airflow, PostgreSQL, Elasticsearch, Django, React',
  },
  {
    name: 'Anticipatory Solar Irradiance Forecasting',
    url: 'https://github.com/HANINIMarwa/Anticipatory-Solar-Irradiance-Forecasting',
    description:
      'Forecasts hourly solar irradiance for five Saudi cities. A second model warns when the forecast is likely to be wrong, so that grid operators can prepare. Made with Reda Jelfa.',
    tools: 'Python, scikit-learn, LightGBM, pandas',
  },
];
