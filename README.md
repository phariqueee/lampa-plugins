<div align="center">
  <img src="assets/crabserver-tv.png" alt="CrabServer TV" width="112">
  <h1>CrabServer TV</h1>
  <p>Ваш медиасервер на телевизоре и компьютере. Один плагин для Lampa.</p>
  <p><a href="https://github.com/phariqueee/lampa-plugins/releases/latest"><b>Android TV</b></a> · <a href="#windows"><b>Windows</b></a> · <a href="#плагин-lampa"><b>Плагин Lampa</b></a></p>
</div>

CrabServer TV — приложение для Android TV / Google TV на базе Rust-ядра [CrabServer](https://github.com/Sheinices/CrabServer). Запускайте сервер на телевизоре или ПК, выбирайте его в Lampa и открывайте свою медиабиблиотеку.

## Скачать

| Платформа | Загрузка |
| --- | --- |
| **Android TV / Google TV (Android 7+)** | [Universal APK](https://github.com/phariqueee/lampa-plugins/releases/download/tv-v0.1.6/CrabServer-TV-0.1.6-universal.apk) · [Все версии](https://github.com/phariqueee/lampa-plugins/releases) |
| **Windows x64** | [CrabServer Setup](https://raw.githubusercontent.com/phariqueee/lampa-plugins/main/windows/CrabServer-Setup.exe) |
| **Lampa** | [Android / TV](https://github.com/lampa-app/LAMPA/releases/tag/v1.14.1) · [Windows](https://github.com/Kolovatoff/lampa-desktop/releases/tag/v1.9.0) |

## Плагин Lampa

```text
https://phariqueee.github.io/lampa-plugins/c.js
```

В Lampa откройте **Настройки → Расширения → Добавить плагин**, вставьте ссылку, подтвердите и перезапустите приложение. При обновлении меняйте ссылку существующего расширения, не добавляйте вторую копию.

[Запасная ссылка через CDN](https://cdn.jsdelivr.net/gh/phariqueee/lampa-plugins@cs/c.js)

## Android TV

1. Установите CrabServer TV и Lampa.
2. В CrabServer TV выберите адрес вашего клиента Lampa (например, `http://lampa.mx`) и запустите сервер.
3. Откройте Lampa и установите плагин по ссылке выше.
4. В Lampa выберите **Настройки → CrabServer / TorrServer → Найти сервер сейчас → Выбрать сервер** и укажите `127.0.0.1:8090`. В разделе **TorrServer** включите **Встроенный клиент**.

## Windows

1. Установите CrabServer Setup и запустите сервер из трея.
2. Откройте Lampa Desktop, установите тот же плагин.
3. В настройках плагина найдите и выберите `127.0.0.1:8090`. Включите встроенный клиент TorrServer в Lampa.

**ПК как сервер, ТВ как плеер:** подключите устройства к одной домашней сети, включите [сетевой доступ на ПК](windows/README.md) и выберите IP-адрес компьютера в плагине Lampa на телевизоре. Запускать локальный сервер на ТВ не нужно.

Отдельное приложение TorrServe не требуется. Откройте **Моя библиотека CrabServer** для своих медиаматериалов.

> [!NOTE]
> CrabServer не предоставляет контент. Используйте свои файлы и разрешённые источники. Если прямой доступ с `my.bylampa.online` блокируется, используйте поддерживаемый клиент. Не отключайте защиту сервера и не открывайте порт 8090 в интернет.

## Подробнее

[Android TV](android/README.md) · [Windows](windows/README.md) · [Обратная связь](https://github.com/phariqueee/lampa-plugins/issues)

## Авторы и исходники

**[phariqueee](https://github.com/phariqueee)** — разработчик проекта.

- [Sheinices / CrabServer](https://github.com/Sheinices/CrabServer) — оригинальное ядро, CrabServerKit и логотип (GPL-3.0).
- [Lampa](https://github.com/yumata/lampa-source), [LAMPA Android](https://github.com/lampa-app/LAMPA) и [Lampa Desktop](https://github.com/Kolovatoff/lampa-desktop) — клиенты и API.
- [YouROK / TorrServer](https://github.com/YouROK/TorrServer) — совместимый протокол; [Jackett](https://github.com/Jackett/Jackett) — API собственных парсеров; [IPTVgeek / MediaInfo](https://github.com/IPTVgeek/lampa-plugins/tree/main/mediainfo) — идея технических подсказок.
- [Claude](https://www.anthropic.com/claude) — первоначальный Windows-установщик.

[Исходник Android](https://raw.githubusercontent.com/phariqueee/lampa-plugins/main/android/CrabServer-TV-0.1.6-source.zip) · [Исходник плагина](crabserver-settings.js) · [Лицензия](android/LICENSE)

Независимый проект, не официальный релиз CrabServer или Lampa.
