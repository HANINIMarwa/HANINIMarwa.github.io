export const projects = [
  {
    name: 'StreamPulse',
    url: 'https://github.com/HANINIMarwa/StreamPulse',
    description:
      'Personal project. A data pipeline for a video-streaming platform. Every hour, Airflow moves new rows from PostgreSQL to a data lake, then to Snowflake. dbt tests the data and builds the tables behind a Power BI dashboard.',
    tools: 'PostgreSQL, Airflow, Snowflake, dbt, Power\u00a0BI, Docker',
  },
  {
    name: 'Banking Lakehouse',
    url: 'https://github.com/HANINIMarwa/banking-lakehouse',
    description:
      'Personal project. A Databricks pipeline that finds bank clients at risk of leaving, and groups of clients linked by transfers. Data goes through bronze, silver and gold layers, and each alert comes with its reason.',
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
    // No link: the repository is private
    name: 'Real-Time Network Intrusion Detection',
    description:
      'A streaming pipeline that detects suspicious network traffic in real time. Kafka receives the events, Spark Streaming analyses them as they arrive, and HDFS stores the results. University team project.',
    tools: 'Apache Spark, Spark Streaming, Kafka, HDFS',
  },
];
