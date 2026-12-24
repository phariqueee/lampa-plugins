<div align="center">
  <img src="assets/crabserver-tv.png" width="112" alt="CrabServer TV">
  <h1>CrabServer TV</h1>
  <p>Медиасервер для Android TV, планшетов и смартфонов. Также установка на Windows.</p>
  <p><b>APK 1.0.2</b> · <b>Rust-ядро 0.4.3</b> · Android 7+</p>
  <p><a href="https://github.com/phariqueee/lampa-plugins/releases/latest"><b>Скачать APK</b></a> · <a href="#windows"><b>Windows</b></a> · <a href="https://github.com/phariqueee/lampa-plugins/tree/lampa-plugin"><b>Плагин Lampa</b></a></p>
</div>

## Скачать

| Платформа | Файл |
| --- | --- |
| Android TV, планшет или смартфон | [Универсальный APK 1.0.2](https://github.com/phariqueee/lampa-plugins/releases/download/tv-v1.0.2/CrabServer-TV-1.0.2-universal.apk) · [Все архитектуры](https://github.com/phariqueee/lampa-plugins/releases/tag/tv-v1.0.2) |
| Windows x64 | [CrabServer Setup](https://raw.githubusercontent.com/phariqueee/lampa-plugins/main/windows/CrabServer-Setup.exe) |
| Lampa | [Android / TV](https://github.com/lampa-app/LAMPA/releases/tag/v1.14.1) · [Windows](https://github.com/Kolovatoff/lampa-desktop/releases/tag/v1.9.0) |

## Android TV

Эта инструкция подходит и для Android-планшетов и смартфонов.

1. Установите CrabServer TV и Lampa.
2. В CrabServer TV откройте **Плагин → Скопировать и открыть Lampa**. [Добавьте плагин](https://github.com/phariqueee/lampa-plugins/tree/lampa-plugin#установка) и перезапустите Lampa.
3. Вернитесь в CrabServer TV. На главной откройте **Lampa**, разрешите найденный адрес или укажите точный адрес сайта вручную.
4. Нажмите **Запустить CrabServer** или **Выбрать сервер** для доступного сервера домашней сети.
5. В Lampa откройте **Настройки → TorrServer** и убедитесь, что **Встроенный клиент** включён. В плагине проверьте выбранный адрес; при необходимости нажмите **Найти сервер сейчас → Выбрать сервер**.

Если порт 8090 занят, остановите другой медиасервер или выберите свободный порт, например 8092.

**Обновление APK:** раздел **О программе → Проверить обновления**. Установите предложенный APK поверх текущего, не удаляя приложение. [Подробности Android](android/README.md).

## Windows

1. Установите CrabServer Setup и запустите сервер из трея.
2. Установите Lampa Desktop, добавьте [плагин](https://github.com/phariqueee/lampa-plugins/tree/lampa-plugin#установка) и перезапустите Lampa.
3. В настройках **TorrServer** проверьте **Встроенный клиент → Да**.
4. В плагине проверьте локальный адрес (`http://localhost:8090` или `http://127.0.0.1:8090`) и зелёный статус.

**ПК как сервер, ТВ как плеер:** [включите сетевой доступ на ПК](windows/README.md) и выберите его IP в плагине Lampa на телевизоре. Запускать локальный CrabServer на ТВ не требуется.

Установщик Windows содержит ядро 0.4.0. Дальнейшие обновления ядра устанавливаются через собственную панель CrabServer. [Инструкция Windows](windows/README.md).

## Исходники

Разработчик оболочки: **[phariqueee](https://github.com/phariqueee)**. Оригинальное Rust-ядро, CrabServerKit и логотип: [Sheinices / CrabServer](https://github.com/Sheinices/CrabServer) (GPL-3.0).

[Исходники Android 1.0.2](android/CrabServer-TV-1.0.2-source.zip) · [Лицензия](android/LICENSE) · [SHA-256](android/SHA256SUMS) · [Главная проекта](https://github.com/phariqueee/lampa-plugins).

> Независимое приложение; не предоставляет контент. Используйте свои файлы и разрешённые источники. Не открывайте порт 8090 в интернет и не отключайте защиту сервера.

