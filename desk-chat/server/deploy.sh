npm run build:docker-for-amd64

docker tag sally-office:latest sallysuite/sally-office:latest

docker push sallysuite/sally-office:latest
