# Elasticsearch Database Structure (US Kibana)

> Generated on: 2026-02-09
> Kibana Version: 8.12.2
> Space: default

## Available Index Patterns (24 total)

| Index Pattern                              | Name                         | Time Field | Purpose                            |
| ------------------------------------------ | ---------------------------- | ---------- | ---------------------------------- |
| `apisix-prod-us-*`                         | prod-logs                    | @timestamp | **Production US API Gateway logs** |
| `apisix-prod-eu-*`                         | apisix-prod-eu               | @timestamp | Production EU API Gateway logs     |
| `apisix-prod*`                             | apisix-prod                  | @timestamp | All production API Gateway logs    |
| `apisix-release-*`                         | release-logs                 | @timestamp | Release environment logs           |
| `apisix-develop-*`                         | apisix-develop               | @timestamp | Development environment logs       |
| `logs-kubernetes.container_logs*`          | Kubernetes Container Logs    | @timestamp | **Kubernetes container logs**      |
| `logs-*`                                   | logs-\*                      | @timestamp | General logs (managed)             |
| `metrics-*`                                | metrics-\*                   | @timestamp | Metrics data (managed)             |
| `metrics-kubernetes.apiserver-*`           | Metrics Kubernetes ApiServer | @timestamp | K8s API server metrics             |
| `*state_pod*`                              | state-pod                    | @timestamp | Pod state data                     |
| `error*`                                   | error_alerter                | timestamp  | **Error/alert data**               |
| `logs-apm.error-default`                   | logs-apm.error-default       | @timestamp | APM error logs                     |
| `traces-apm*,apm-*,logs-apm*,metrics-apm*` | APM                          | @timestamp | APM traces & metrics               |
| `synthetics-*`                             | Synthetics monitoring        | @timestamp | Synthetic monitoring               |
| `.internal.alerts-*`                       | Alerts View                  | @timestamp | Internal alerts                    |
| `local-score-history*`                     | local-score-history          | createdAt  | Score history data                 |

---

## Key Index Field Structures

### 1. apisix-prod-us-\* (API Gateway Logs)

Core fields for API request/response tracking:

#### Request Fields

| Field               | Type | Description                   |
| ------------------- | ---- | ----------------------------- |
| `request.uri`       | text | Request URI path              |
| `request.url`       | text | Full request URL              |
| `request.method`    | text | HTTP method (GET, POST, etc.) |
| `request.body`      | text | Request body content          |
| `request.size`      | long | Request size in bytes         |
| `request.headers.*` | text | Request headers (nested)      |

#### Response Fields

| Field                | Type | Description               |
| -------------------- | ---- | ------------------------- |
| `response.status`    | long | HTTP status code          |
| `response.body`      | text | Response body content     |
| `response.size`      | long | Response size in bytes    |
| `response.headers.*` | text | Response headers (nested) |

#### Latency Fields

| Field              | Type       | Description               |
| ------------------ | ---------- | ------------------------- |
| `latency`          | float/long | Total latency             |
| `apisix_latency`   | float/long | APISIX processing latency |
| `upstream_latency` | long       | Upstream service latency  |

#### Identity Fields

| Field                          | Type | Description        |
| ------------------------------ | ---- | ------------------ |
| `request.headers.x-account-id` | text | Account identifier |
| `request.headers.x-user-id`    | text | User identifier    |
| `request.headers.x-user-email` | text | User email         |
| `request.headers.x-user-name`  | text | User name          |

#### Routing Fields

| Field        | Type | Description             |
| ------------ | ---- | ----------------------- |
| `service_id` | text | Service identifier      |
| `route_id`   | text | Route identifier        |
| `upstream`   | text | Upstream server address |
| `feature`    | text | Feature identifier      |

#### Other Fields

| Field        | Type | Description        |
| ------------ | ---- | ------------------ |
| `@timestamp` | date | Event timestamp    |
| `client_ip`  | text | Client IP address  |
| `start_time` | long | Request start time |

---

### 2. logs-kubernetes.container_logs\* (Kubernetes Logs)

ECS-compliant fields for container logs:

#### Agent Fields

| Field           | Type    | Description     |
| --------------- | ------- | --------------- |
| `agent.id`      | keyword | Agent unique ID |
| `agent.name`    | keyword | Agent name      |
| `agent.type`    | keyword | Agent type      |
| `agent.version` | keyword | Agent version   |

#### Cloud Fields

| Field                     | Type    | Description          |
| ------------------------- | ------- | -------------------- |
| `cloud.provider`          | keyword | Cloud provider (aws) |
| `cloud.region`            | keyword | Cloud region         |
| `cloud.availability_zone` | keyword | Availability zone    |
| `cloud.instance.id`       | keyword | Instance ID          |
| `cloud.instance.name`     | keyword | Instance name        |
| `cloud.machine.type`      | keyword | Machine type         |
| `cloud.account.id`        | keyword | Cloud account ID     |

#### Container Fields

| Field                  | Type    | Description       |
| ---------------------- | ------- | ----------------- |
| `container.id`         | keyword | Container ID      |
| `container.name`       | keyword | Container name    |
| `container.image.name` | keyword | Container image   |
| `container.runtime`    | keyword | Container runtime |

#### Kubernetes Fields

| Field                         | Type    | Description           |
| ----------------------------- | ------- | --------------------- |
| `kubernetes.namespace`        | keyword | K8s namespace         |
| `kubernetes.pod.name`         | keyword | Pod name              |
| `kubernetes.pod.ip`           | ip      | Pod IP address        |
| `kubernetes.pod.uid`          | keyword | Pod UID               |
| `kubernetes.deployment.name`  | keyword | Deployment name       |
| `kubernetes.replicaset.name`  | keyword | ReplicaSet name       |
| `kubernetes.statefulset.name` | keyword | StatefulSet name      |
| `kubernetes.daemonset.name`   | keyword | DaemonSet name        |
| `kubernetes.container.name`   | keyword | Container name in pod |
| `kubernetes.container.image`  | keyword | Container image       |
| `kubernetes.node.name`        | keyword | Node name             |
| `kubernetes.node.hostname`    | keyword | Node hostname         |
| `kubernetes.labels.*`         | keyword | Pod labels (dynamic)  |

#### Host Fields

| Field              | Type    | Description       |
| ------------------ | ------- | ----------------- |
| `host.hostname`    | keyword | Host hostname     |
| `host.ip`          | ip      | Host IP addresses |
| `host.name`        | keyword | Host name         |
| `host.os.name`     | keyword | OS name           |
| `host.os.platform` | keyword | OS platform       |
| `host.os.version`  | keyword | OS version        |

#### Log Fields

| Field           | Type    | Description                |
| --------------- | ------- | -------------------------- |
| `message`       | text    | Log message content        |
| `stream`        | keyword | Log stream (stdout/stderr) |
| `log.file.path` | keyword | Log file path              |
| `log.offset`    | long    | Log offset                 |

#### Data Stream Fields

| Field                   | Type    | Description      |
| ----------------------- | ------- | ---------------- |
| `data_stream.dataset`   | keyword | Dataset name     |
| `data_stream.namespace` | keyword | Namespace        |
| `data_stream.type`      | keyword | Data stream type |

---

### 3. error\* (Error/Alert Index)

Fields for error tracking and alerting:

#### Service Fields

| Field                | Type | Description                |
| -------------------- | ---- | -------------------------- |
| `ServiceName`        | text | Service name (capitalized) |
| `serviceName`        | text | Service name               |
| `serviceEnvironment` | text | Service environment        |
| `Environment`        | text | Environment name           |

#### Alert Fields

| Field               | Type | Description       |
| ------------------- | ---- | ----------------- |
| `alert_id`          | text | Alert identifier  |
| `alert_instance_id` | text | Alert instance ID |
| `alert_status`      | text | Alert status      |
| `alert_url`         | text | Alert URL         |
| `rule_id`           | text | Rule identifier   |
| `rule_name`         | text | Rule name         |
| `rule_version`      | text | Rule version      |

#### Error Fields

| Field             | Type | Description     |
| ----------------- | ---- | --------------- |
| `error_message`   | text | Error message   |
| `content_message` | text | Content message |
| `context_message` | text | Context message |
| `context`         | text | Error context   |
| `reason`          | text | Error reason    |
| `severity`        | text | Error severity  |

#### Timing Fields

| Field                      | Type | Description              |
| -------------------------- | ---- | ------------------------ |
| `timestamp`                | date | Event timestamp          |
| `timestamp_triggered`      | text | Trigger timestamp        |
| `timestamp_scheduled`      | text | Scheduled timestamp      |
| `alert_execution_duration` | text | Alert execution duration |

#### Threshold Fields

| Field                               | Type | Description               |
| ----------------------------------- | ---- | ------------------------- |
| `threshold`                         | text | Threshold value           |
| `triggerValue`                      | text | Triggered value           |
| `alert_conditions.threshold`        | text | Alert condition threshold |
| `alert_conditions.triggered_value`  | text | Alert triggered value     |
| `kibana.alert.evaluation.threshold` | text | Kibana alert threshold    |
| `kibana.alert.reason`               | text | Kibana alert reason       |

---

## Common Field Patterns

### Text Fields with Keyword Sub-fields

Most text fields have a `.keyword` sub-field for exact matching and aggregations:

- `request.uri` → `request.uri.keyword`
- `service_id` → `service_id.keyword`
- `ServiceName` → `ServiceName.keyword`

### Common Time Fields

| Index Pattern          | Time Field   |
| ---------------------- | ------------ |
| Most indexes           | `@timestamp` |
| `error*`               | `timestamp`  |
| `local-score-history*` | `createdAt`  |

### Field Types Summary

| Type      | Examples                                        |
| --------- | ----------------------------------------------- |
| `date`    | `@timestamp`, `timestamp`, `event.ingested`     |
| `long`    | `response.status`, `request.size`, `log.offset` |
| `float`   | `latency`, `apisix_latency`                     |
| `ip`      | `host.ip`, `kubernetes.pod.ip`                  |
| `keyword` | Most identifier and label fields                |
| `text`    | Message content, bodies, URIs                   |
| `boolean` | `elastic_agent.snapshot`, `host.containerized`  |
