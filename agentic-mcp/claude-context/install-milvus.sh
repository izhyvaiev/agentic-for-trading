#!/usr/bin/env bash

# Licensed to the LF AI & Data foundation under one
# or more contributor license agreements. See the NOTICE file
# distributed with this work for additional information
# regarding copyright ownership. The ASF licenses this file
# to you under the Apache License, Version 2.0 (the
# "License"); you may not use this file except in compliance
# with the License. You may obtain a copy of the License at
#
#     http://www.apache.org/licenses/LICENSE-2.0
#
# Unless required by applicable law or agreed to in writing, software
# distributed under the License is distributed on an "AS IS" BASIS,
# WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
# See the License for the specific language governing permissions and
# limitations under the License.

MILVUS_CONTAINER_NAME=${MILVUS_CONTAINER_NAME:-milvus-standalone}
MILVUS_IMAGE=${MILVUS_IMAGE:-milvusdb/milvus:latest}
MILVUS_DATA_VOLUME=${MILVUS_DATA_VOLUME:-milvus_data}
MILVUS_CONFIG_VOLUME=${MILVUS_CONFIG_VOLUME:-milvus_config}

run_embed() {
    sudo docker volume create "$MILVUS_DATA_VOLUME" 1> /dev/null
    sudo docker volume create "$MILVUS_CONFIG_VOLUME" 1> /dev/null

    milvus_uid=$(sudo docker run --rm --entrypoint sh "$MILVUS_IMAGE" -lc 'id -u')
    milvus_gid=$(sudo docker run --rm --entrypoint sh "$MILVUS_IMAGE" -lc 'id -g')

    # Ensure the data volume is writable for the Milvus container user.
    sudo docker run --rm --user 0:0 \
        -v "$MILVUS_DATA_VOLUME":/var/lib/milvus \
        --entrypoint sh "$MILVUS_IMAGE" -lc "
set -e
mkdir -p /var/lib/milvus/etcd /var/lib/milvus/data /var/lib/milvus/index /var/lib/milvus/wal
chown -R ${milvus_uid}:${milvus_gid} /var/lib/milvus
"

    # Copy default configs from the image into the config volume (only on first run).
    # Mounting a volume directly on /milvus/configs hides the image defaults, so we pre-populate it.
    sudo docker run --rm --user 0:0 \
        -v "$MILVUS_CONFIG_VOLUME":/cfg \
        --entrypoint sh "$MILVUS_IMAGE" -lc "
set -e
if [ -z \"\$(ls -A /cfg 2>/dev/null || true)\" ]; then
  cp -a /milvus/configs/. /cfg/
fi

if [ ! -f /cfg/embedEtcd.yaml ]; then
  cat > /cfg/embedEtcd.yaml <<\"EOF\"
listen-client-urls: http://127.0.0.1:2379
advertise-client-urls: http://127.0.0.1:2379
quota-backend-bytes: 4294967296
auto-compaction-mode: revision
auto-compaction-retention: \"1000\"
EOF
fi

if [ ! -f /cfg/user.yaml ]; then
  cat > /cfg/user.yaml <<\"EOF\"
# Extra config to override default milvus.yaml
EOF
fi

chown -R ${milvus_uid}:${milvus_gid} /cfg
"

    sudo docker run -d \
        --name "$MILVUS_CONTAINER_NAME" \
        --restart unless-stopped \
        --security-opt seccomp:unconfined \
        -e ETCD_USE_EMBED=true \
        -e ETCD_DATA_DIR=/var/lib/milvus/etcd \
        -e ETCD_CONFIG_PATH=/milvus/configs/embedEtcd.yaml \
        -e COMMON_STORAGETYPE=local \
        -e DEPLOY_MODE=STANDALONE \
        -v "$MILVUS_DATA_VOLUME":/var/lib/milvus \
        -v "$MILVUS_CONFIG_VOLUME":/milvus/configs \
        -p 19530:19530 \
        -p 9091:9091 \
        --health-cmd="curl -f http://localhost:9091/healthz" \
        --health-interval=30s \
        --health-start-period=90s \
        --health-timeout=20s \
        --health-retries=3 \
        "$MILVUS_IMAGE" \
        milvus run standalone  1> /dev/null
}

wait_for_milvus_running() {
    echo "Wait for Milvus Starting..."
    while true
    do
        res=`sudo docker ps|grep "$MILVUS_CONTAINER_NAME"|grep healthy|wc -l`
        if [ $res -eq 1 ]
        then
            echo "Start successfully."
            echo "To change the default Milvus configuration, edit /milvus/configs/user.yaml inside the $MILVUS_CONFIG_VOLUME Docker volume and then restart the service."
            break
        fi
        sleep 1
    done
}

start() {
    res=`sudo docker ps|grep "$MILVUS_CONTAINER_NAME"|grep healthy|wc -l`
    if [ $res -eq 1 ]
    then
        echo "Milvus is running."
        exit 0
    fi

    res=`sudo docker ps -a|grep "$MILVUS_CONTAINER_NAME"|wc -l`
    if [ $res -eq 1 ]
    then
        sudo docker start "$MILVUS_CONTAINER_NAME" 1> /dev/null
    else
        run_embed
    fi

    if [ $? -ne 0 ]
    then
        echo "Start failed."
        exit 1
    fi

    wait_for_milvus_running
}

stop() {
    sudo docker stop "$MILVUS_CONTAINER_NAME" 1> /dev/null

    if [ $? -ne 0 ]
    then
        echo "Stop failed."
        exit 1
    fi
    echo "Stop successfully."

}

delete_container() {
    res=`sudo docker ps|grep "$MILVUS_CONTAINER_NAME"|wc -l`
    if [ $res -eq 1 ]
    then
        echo "Please stop Milvus service before delete."
        exit 1
    fi
    sudo docker rm "$MILVUS_CONTAINER_NAME" 1> /dev/null
    if [ $? -ne 0 ]
    then
        echo "Delete milvus container failed."
        exit 1
    fi
    echo "Delete milvus container successfully."
}

delete() {
    read -p "Please confirm if you'd like to proceed with the delete. This operation will delete the container and data. Confirm with 'y' for yes or 'n' for no. > " check
    if [ "$check" == "y" ] ||[ "$check" == "Y" ];then
        delete_container
        sudo docker volume rm "$MILVUS_DATA_VOLUME" 1> /dev/null 2>&1
        sudo docker volume rm "$MILVUS_CONFIG_VOLUME" 1> /dev/null 2>&1
        echo "Delete successfully."
    else
        echo "Exit delete"
        exit 0
    fi
}

upgrade() {
    read -p "Please confirm if you'd like to proceed with the upgrade. The default will be to the latest version. Confirm with 'y' for yes or 'n' for no. > " check
    if [ "$check" == "y" ] ||[ "$check" == "Y" ];then
        upgrade_image=${2:-milvusdb/milvus:latest}
        sudo docker pull "$upgrade_image" 1> /dev/null

        res=`sudo docker ps -a|grep "$MILVUS_CONTAINER_NAME"|wc -l`
        if [ $res -eq 1 ]
        then
            stop
            delete_container
        fi

        MILVUS_IMAGE="$upgrade_image"
        run_embed
        wait_for_milvus_running
        echo "Upgrade successfully."
    else
        echo "Exit upgrade"
        exit 0
    fi
}

case $1 in
    restart)
        stop
        start
        ;;
    start)
        start
        ;;
    stop)
        stop
        ;;
    upgrade)
        upgrade
        ;;
    delete)
        delete
        ;;
    *)
        echo "please use bash install-milvus.sh restart|start|stop|upgrade|delete"
        ;;
esac
