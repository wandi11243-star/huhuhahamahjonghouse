# Apache minimal untuk menguji api/public/.htaccess seperti di hosting (dipakai scripts/apache.ps1).
# Token {{...}} diisi oleh skrip.
ServerRoot "{{APACHE}}"
Listen {{PORT}}
ServerName 127.0.0.1:{{PORT}}
PidFile "{{TMP}}/httpd.pid"
ErrorLog "{{TMP}}/error.log"
LogLevel warn
LoadModule authz_core_module modules/mod_authz_core.so
LoadModule mime_module modules/mod_mime.so
LoadModule dir_module modules/mod_dir.so
LoadModule alias_module modules/mod_alias.so
LoadModule env_module modules/mod_env.so
LoadModule headers_module modules/mod_headers.so
LoadModule negotiation_module modules/mod_negotiation.so
LoadModule rewrite_module modules/mod_rewrite.so
LoadModule proxy_module modules/mod_proxy.so
LoadModule proxy_fcgi_module modules/mod_proxy_fcgi.so
LoadModule setenvif_module modules/mod_setenvif.so
TypesConfig conf/mime.types
# PHP lewat php-cgi (FastCGI), bukan mod_php: DLL mod_php Laragon bentrok versi dengan ekstensi PHP 8.4.
# Satu-satunya skrip PHP di public/ adalah index.php, jadi SCRIPT_FILENAME ditetapkan langsung (jalur Windows tidak terbaca benar oleh mod_proxy_fcgi).
ProxyFCGISetEnvIf "true" SCRIPT_FILENAME "{{DOCROOT}}/index.php"
ProxyPassMatch "^/(.*\.php(/.*)?)$" "fcgi://127.0.0.1:{{FCGI}}/index.php"
# Hanya untuk uji lokal: jangan alihkan ke HTTPS (lihat .htaccess).
SetEnvIf Host . HH_ALLOW_HTTP=1
AddType application/manifest+json .webmanifest
DirectoryIndex index.html index.php
DocumentRoot "{{DOCROOT}}"
<Directory "{{DOCROOT}}">
    AllowOverride All
    Require all granted
</Directory>
