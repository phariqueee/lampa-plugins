<div align="center">
  <img src="assets/crabserver-tv.png" width="112" alt="CrabServer TV">
  <h1>CrabServer TV</h1>
  <p>Медиасервер для Android TV, планшетов, смартфонов и Windows.</p>
  <p><b>APK 1.0.8</b> · <b>Rust-ядро 0.4.6</b> · Android 7+</p>
  <p><b>Ветка crabserver-tv</b> · <a href="https://github.com/phariqueee/lampa-plugins"><b>← Главная проекта</b></a> · <a href="https://github.com/phariqueee/lampa-plugins/tree/lampa-plugin"><b>Ветка lampa-plugin →</b></a></p>
  <p><a href="https://github.com/phariqueee/lampa-plugins/releases/tag/tv-v1.0.8"><b>Скачать</b></a> · <a href="#windows"><b>Windows</b></a></p>
</div>

> [!WARNING]
> **Адрес my.bylampa.online не работает с CrabServer.**

## Скачать

| Платформа | Файл |
| --- | --- |
| Android TV, планшет или смартфон | [Универсальный APK 1.0.8](https://github.com/phariqueee/lampa-plugins/releases/download/tv-v1.0.8/CrabServer-TV-1.0.8-universal.apk) · [Все архитектуры](https://github.com/phariqueee/lampa-plugins/releases/tag/tv-v1.0.8) |
| Windows x64 | [CrabServer Setup 0.4.5.1](https://github.com/phariqueee/lampa-plugins/releases/download/tv-v1.0.5/CrabServer-Windows-Setup-0.4.5.1.exe) |
| Lampa | [Android / TV](https://github.com/lampa-app/LAMPA/releases/tag/v1.14.1) · [Windows](https://github.com/Kolovatoff/lampa-desktop/releases/tag/v1.9.0) |

[Что нового в 1.0.8](android/CHANGELOG-1.0.8.md).

## Android TV

Инструкция подходит и для планшетов, и для смартфонов Android.

1. Установите CrabServer TV и Lampa. При первом запуске выберите светлую или тёмную тему и пройдите обучающий тур. Повторить его можно в конце **О программе**; пройденное обучение не запускается снова при обновлении.
2. В CrabServer TV откройте **Плагин → Скопировать и открыть Lampa**. В Lampa: **Настройки → Расширения → Добавить плагин**. Подтвердите установку, если Lampa спросит, вставьте ссылку и нажмите **Готово**. При необходимости перезапустите Lampa.
3. Вернитесь в CrabServer TV. На главной нажмите **Lampa**, разрешите найденный адрес или укажите точный адрес сайта вручную. При подтверждённом VPN появится жёлтая подсказка о возможном снижении скорости загрузки.
4. Запустите локальный CrabServer. Если сервер уже запущен на другом устройстве домашней сети, локальный запуск не требуется.
5. В Lampa откройте **Настройки → CrabServer** и убедитесь, что сервер доступен и адрес верный. Если в настройках TorrServer есть **Встроенный клиент**, он должен быть включён.

Приложение дополнительно ищет домашние серверы через Bonjour, если сервер объявляет себя в сети. Обычный поиск сохранён. Плагин автоматически ищет серверы при запуске. Локальный CrabServer в приоритете. Если поиск не сработал, нажмите **Повторить поиск**. После остановки службы кнопка **Возобновить поиск** запускает только поиск домашней сети, не локальное ядро. Умный выбор домашнего сервера включается отдельно в настройках CrabServer TV, ручной выбор доступен при выключенном умном выборе или когда тот не сработал.

Для своих разрешённых источников откройте в Lampa **Настройки → CrabServer → Настроить парсеры с ПК или телефона**. QR-код, локальный адрес и код показаны вместе. Сеанс действует 5 минут; сохранение подтвердите на устройстве. В 1.0.6 потерянный ответ можно получить повторно в рамках той же сессии.

**Обновление APK:** при безопасном запуске предложение посмотреть доступное обновление («Посмотреть» или «Позже») показывается один раз на новую версию и не запускает загрузку. Вручную: **О программе → Проверить обновления**. Перед загрузкой можно открыть **Что нового**. Видны этапы загрузки и проверки APK; установить обновление нужно поверх текущего приложения, не удаляя его. Если проверка на старом Android не проходит, используйте APK со [страницы релиза](https://github.com/phariqueee/lampa-plugins/releases/tag/tv-v1.0.8). [Дополнительные параметры](android/README.md).

## Prisma TV

Поддерживается прямое ручное подключение [Prisma TV](https://github.com/Sheinices/Prisma_TV) к CrabServer. Отдельный плагин не требуется.

## Windows

1. Установите CrabServer Setup и запустите сервер из трея.
2. Установите Lampa Desktop, добавьте [плагин](https://github.com/phariqueee/lampa-plugins/tree/lampa-plugin#установка) и перезапустите Lampa.
3. В настройках **TorrServer** проверьте **Встроенный клиент → Да**.
4. В плагине проверьте доступность локального сервера и его адрес (`http://localhost:8090` или `http://127.0.0.1:8090`).

**ПК как сервер, ТВ как плеер:** [включите сетевой доступ на ПК](windows/README.md), подключите устройства к одной домашней сети и выберите сервер ПК в Lampa на телевизоре. Запускать локальный CrabServer на ТВ не требуется.

Установщик Windows 0.4.5.1 содержит ядро 0.4.5. [Инструкция Windows](windows/README.md).

## Проверка безопасности релизов

Для новых релизов проверка финальных файлов в VirusTotal является обязательным этапом. Ссылки на отчёты приводятся в описании релиза. Результаты проверки относятся к конкретным SHA-256 файлов и не являются гарантией безопасности.

## Исходники

Разработчик оболочки: **[phariqueee](https://github.com/phariqueee)**. Оригинальное Rust-ядро, CrabServerKit и логотип: [Sheinices / CrabServer](https://github.com/Sheinices/CrabServer) (GPL-3.0).

[Исходники Android 1.0.8](https://github.com/phariqueee/lampa-plugins/releases/download/tv-v1.0.8/CrabServer-TV-1.0.8-source.zip) · [Исходники ядра 0.4.6](https://github.com/phariqueee/lampa-plugins/releases/download/tv-v1.0.8/CrabServer-0.4.6-source.tar.gz) · [Лицензия](android/LICENSE) · [SHA-256](https://github.com/phariqueee/lampa-plugins/releases/download/tv-v1.0.8/SHA256SUMS) · [Главная проекта](https://github.com/phariqueee/lampa-plugins).

> Независимое приложение; не предоставляет контент. Используйте свои файлы и разрешённые источники. Не открывайте порт 8090 в интернет и не отключайте защиту сервера.
