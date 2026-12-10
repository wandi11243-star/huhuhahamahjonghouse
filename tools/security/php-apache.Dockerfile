# Apache + PHP 8.4 untuk pemindaian keamanan di CI: menjalankan public/.htaccess apa adanya (mod_rewrite, mod_headers),
# seperti hosting cPanel. Dokumen root = api/public yang di-mount di /var/www/html. Berjalan di port 8002.
FROM php:8.4-apache
RUN docker-php-ext-install pdo_mysql \
 && a2enmod rewrite headers \
 && sed -i 's/Listen 80/Listen 8002/' /etc/apache2/ports.conf \
 && sed -i 's/:80>/:8002>/; s#/var/www/html#/var/www/html/public#' /etc/apache2/sites-available/000-default.conf \
 && printf '<Directory /var/www/html/public>\n  AllowOverride All\n  Require all granted\n</Directory>\nServerTokens Prod\nServerSignature Off\n' > /etc/apache2/conf-available/zz-hh.conf \
 && a2enconf zz-hh \
 && echo 'expose_php=Off' > /usr/local/etc/php/conf.d/hh.ini
# Port 8002 > 1024, jadi Apache tidak perlu root.
RUN mkdir -p /var/run/apache2 /var/lock/apache2 \
 && chown -R www-data:www-data /var/run/apache2 /var/lock/apache2 /var/log/apache2
USER www-data
