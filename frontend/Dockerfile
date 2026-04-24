FROM nginx:1.27-alpine

RUN apk add --no-cache curl

COPY frontend/ /usr/share/nginx/html/
COPY imagenes/ /usr/share/nginx/html/imagenes/
RUN chmod -R a+rX /usr/share/nginx/html
COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80
