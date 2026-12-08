# PHP 8.4 dengan pcov, hanya untuk mengukur coverage Pest secara lokal (Laragon tidak menyertakan pcov).
FROM php:8.4-cli-bookworm
RUN apt-get update \
 && apt-get install -y --no-install-recommends libzip-dev libicu-dev unzip \
 && docker-php-ext-install pdo_mysql zip intl bcmath \
 && pecl install pcov && docker-php-ext-enable pcov \
 && rm -rf /var/lib/apt/lists/*
RUN useradd --create-home --uid 1000 tester
USER tester
