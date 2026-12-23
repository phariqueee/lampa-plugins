# 🦀 CrabServer / TorrServer для Lampa

**Проект [phariqueee](https://github.com/phariqueee):** плагин для Lampa / byLampa, автоустановщик для Windows и отдельный сервер CrabServer TV для Android TV / Google TV.

## 1. Скачать всё необходимое

| Программа | Скачать |
| --- | --- |
| **CrabServer Setup для Windows (x64)** | [CrabServer-Setup.exe](https://raw.githubusercontent.com/phariqueee/lampa-plugins/main/windows/CrabServer-Setup.exe) · [Инструкция](windows/README.md) |
| **CrabServer TV 0.1.1 — Android 7+** | **[Universal — 51,1 МБ](https://github.com/phariqueee/lampa-plugins/releases/download/tv-v0.1.1/CrabServer-TV-0.1.1-universal.apk)** · [ARM64 — 13,22 МБ](https://raw.githubusercontent.com/phariqueee/lampa-plugins/main/android/CrabServer-TV-0.1.1-arm64-v8a.apk) · [ARMv7 — 11,93 МБ](https://raw.githubusercontent.com/phariqueee/lampa-plugins/main/android/CrabServer-TV-0.1.1-armeabi-v7a.apk) · [x86 — 14,32 МБ](https://raw.githubusercontent.com/phariqueee/lampa-plugins/main/android/CrabServer-TV-0.1.1-x86.apk) · [x86_64 — 14,03 МБ](https://raw.githubusercontent.com/phariqueee/lampa-plugins/main/android/CrabServer-TV-0.1.1-x86_64.apk) · [Инструкция](android/README.md) |
| Lampa Desktop — Windows, macOS, Linux | [Релизы независимого клиента Kolovatoff](https://github.com/Kolovatoff/lampa-desktop/releases/latest) |
| Lampa — Android / Android TV / Google TV | [APK](https://github.com/lampa-app/LAMPA/releases/latest/download/app-lite-release.apk) · [Релизы](https://github.com/lampa-app/LAMPA/releases) |
| Lampa в браузере | [Веб-версия](https://yumata.github.io/lampa/) |
| Оригинальный CrabServer — ПК | [Sheinices / CrabServer](https://github.com/Sheinices/CrabServer/releases/latest) |
| Оригинальный CrabPlay — Android | [Sheinices / CrabPlay](https://github.com/Sheinices/CrabPlay/releases/latest) |
| TorrServer — ПК | [YouROK / TorrServer](https://github.com/YouROK/TorrServer/releases/latest) |
| TorrServe — Android / Android TV | [YouROK / TorrServe](https://github.com/YouROK/TorrServe/releases/latest) |

Универсальная сборка поддерживает все четыре архитектуры. Если не знаете ABI, скачайте **[универсальный APK](https://github.com/phariqueee/lampa-plugins/releases/download/tv-v0.1.1/CrabServer-TV-0.1.1-universal.apk)** из [релиза 0.1.1](https://github.com/phariqueee/lampa-plugins/releases/tag/tv-v0.1.1). Компактные APK доступны по ссылкам выше. Для большинства современных ТВ выбирайте ARM64, для 32-битных — ARMv7. Архитектуру ОС можно проверить через ADB: `adb shell getprop ro.product.cpu.abilist`.

### Плагин Lampa

Короткая ссылка:
```text
https://cdn.jsdelivr.net/gh/phariqueee/lampa-plugins@cs/c.js
```

[Точная текущая версия (без кеша ветки)](https://cdn.jsdelivr.net/gh/phariqueee/lampa-plugins@1c5f1a4/c.js) · [Исходный JavaScript](crabserver-settings.js)

## 2. Установка CrabServer на ПК

1. Скачайте Windows-установщик из таблицы.
2. Запустите мастер: он установит оригинальный CrabServer 0.4.0 и Tray для текущего пользователя без прав администратора. Автозапуск и ярлык на рабочем столе включаются по выбору.
3. Нажмите «Запустить CrabServer». Значок появится в системном трее; двойной щелчок открывает панель `http://127.0.0.1:8090/`.
4. Чтобы обновить ядро до нового официального выпуска, откройте «О сервере» → «Проверить обновления» → «Обновить сервер». Tray также умеет проверять обновления. Переустанавливать установщик после обновления не нужно.
5. Если Lampa на ТВ, подключите ТВ и ПК к одной домашней сети. Проверьте доступность порта 8090 в частной сети; не открывайте его в интернет.

[Подробная инструкция, контрольная сумма, удаление и исходник установщика](windows/README.md).

## 3. Установка CrabServer TV на телевизор

**CrabServer TV 0.1.1** — самостоятельное приложение на оригинальном Rust-ядре CrabServer 0.4.0, без отдельного плеера.

- Интерфейс на русском, управление пультом.
- Запуск сервера, выбор порта, работа в фоне, автозапуск при включении ТВ.
- Нативное обнаружение CrabServer и TorrServer на других устройствах.
- Автоматическая проверка обновлений приложения при открытии; скачивание новой версии только по вашему выбору.
- Компактные архитектурные сборки 11,93–14,32 МБ; удалены только статические символы, исполняемые части Rust-ядра и динамические символы сохранены.

**Порядок действий**

1. Скачайте подходящий APK, скопируйте на телевизор и установите через файловый менеджер. Разрешите установку только из доверенного источника.
2. Откройте CrabServer TV. Если нужен сервер на самом ТВ, нажмите «Запустить CrabServer». Стандартный порт 8090; если он уже занят TorrServe, выберите, например, 8092.
3. Для поиска серверов на ПК или планшете запускать локальное ядро необязательно. Дождитесь списка или нажмите «Обновить список».
4. Откройте Lampa и установите плагин по короткой ссылке.
5. В разделе CrabServer / TorrServer нажмите «Найти сервер сейчас», затем «Выбрать сервер». Вручную вводить IP заранее не нужно.
6. Для фоновой работы не останавливайте службу приложения. Доступ из домашней сети включайте только в доверенной сети; по умолчанию локальный сервер доступен лишь самому ТВ.

[Полная инструкция Android TV, исходники, SHA-256 и сведения о сборке](android/README.md).

## 4. Как добавить плагин в Lampa на ПК или ТВ

1. Запустите Lampa / byLampa и откройте ⚙️ «Настройки».
2. Выберите «Расширения» → «Добавить плагин» (в некоторых сборках «Плагины»).
3. Вставьте короткую ссылку:
   ```text
   https://cdn.jsdelivr.net/gh/phariqueee/lampa-plugins@cs/c.js
   ```
4. Подтвердите установку и полностью перезапустите Lampa.
5. Прокрутите главное меню настроек до конца. Появится раздел CrabServer / TorrServer, шапка Lampa не меняется.

## 5. Как пользоваться плагином

| Пункт | Назначение |
| --- | --- |
| Проверить сейчас | Проверка основного, дополнительного и локального адресов. |
| Домашняя подсеть | Только ваша частная IPv4-сеть, например 192.168.1.0/24. |
| Автопоиск при запуске | Опциональный поиск, если сохранённые адреса не отвечают. |
| Найти сервер сейчас | Ручной поиск доступных серверов, даже если текущий работает. |
| Остановить поиск | Отмена текущей проверки. |
| Выбрать сервер | Список найденных серверов и переключение между ними без автоматической замены адреса. |
| Кнопка просмотра в карточке | «Смотреть из CrabServer» открывает существующую личную библиотеку выбранного локального CrabServer. Не добавляет источники фильмов; можно отключить. |

🟢 «Доступен» — сервер ответил на /echo, распознаны название и версия. 🔴 «Нет связи» — адреса не ответили. 🟡 «Найден — подключить» — сервер найден, но настройки Lampa ещё не менялись. «Нужна авторизация» — сервер требует учётные данные.

**На ПК:** плагин проверяет сохранённые адреса и выбранную частную подсеть на стандартном порту 8090. Для веб-поиска укажите корректную подсеть /24, например если ПК 192.168.1.23 и маска 255.255.255.0, то 192.168.1.0/24.

**На Android TV:** если WebView ограничивает поиск, используйте установленное CrabServer TV. Плагин читает готовый список через локальный интерфейс 127.0.0.1:8091. Никаких паролей при поиске не передаётся, адрес подключения меняется только по вашему выбору.

## 6. Если что-то не работает

- Нет плагина — проверьте ссылку и полностью перезапустите Lampa. При кешировании короткой ссылки попробуйте точную версию из раздела 1.
- Нет сервера в списке — убедитесь, что устройства в одной домашней сети, сервер запущен, порт и правила брандмауэра верны. На ТВ откройте CrabServer TV и дождитесь завершения поиска.
- Порт занят — остановите другой локальный сервер или выберите свободный порт.
- Зелёный статус не означает, что видео гарантированно воспроизводится: он подтверждает доступность сервера. WAF оригинального CrabServer 0.4.0 блокирует `bylampa.online` и его поддомены для прямого доступа из WebView; используйте разрешённый клиент, например [официальный HTTPS-каталог](https://yumata.github.io/lampa/). На ПК обнаружение локального сервера с этой веб-версией подтверждено.
- Кнопка «Смотреть из CrabServer» проверяет сервер через браузер и открывает собственную библиотеку Lampa (`mytorrents`), если клиент поддерживает её. Не ищет и не добавляет торренты. 15 автоматических проверок кнопки пройдены, проверка на реальной карточке ожидается.
- Слабый ТВ — выбирайте APK под конкретную архитектуру; уменьшенный размер установки не гарантирует определённый расход памяти при активном просмотре.

## 7. Проверка и совместимость

- byLampa на Windows: загрузка плагина, настройки и зелёный статус CrabServer 0.4.0 подтверждены.
- Реальный Android TV: версия CrabServer TV 0.1.0 и плагин обнаружили три сервера — CrabServer на ПК, TorrServer на планшете и CrabServer на самом телевизоре.
- CrabServer TV 0.1.1: 37 автоматических проверок, APK подписаны, архитектуры, содержимое и контрольные суммы проверены. Плагин с нативным поиском — 45 проверок. Работа 0.1.1 на реальном Android TV подтверждена разработчиком.
- Официальная Lampa в HTTPS-браузере обнаружила локальный CrabServer на ПК. Прямое воспроизведение пока не подтверждено. 
- Windows-установщик: 45 файлов оригинального ядра побайтно сверены, EXE пересобран и проверен статически; обновлённый мастер установки на Windows ещё не запущен.

## 8. Авторы и исходники

**Разработчик проекта, плагина, CrabServer TV и независимого Windows-установщика:** [phariqueee](https://github.com/phariqueee).

- [Sheinices и контрибьюторы CrabServer](https://github.com/Sheinices/CrabServer) — оригинальное Rust-ядро, CrabServerKit, документация и [логотип](https://github.com/Sheinices/CrabServer/blob/v0.4.0/web/favicon.png); GPL-3.0.
- [yumata / Lampa](https://github.com/yumata/lampa-source), [lampa-app / LAMPA](https://github.com/lampa-app/LAMPA) и контрибьюторы — клиент, Settings API, Android-интерфейс.
- [YouROK / TorrServer](https://github.com/YouROK/TorrServer) и [TorrServe](https://github.com/YouROK/TorrServe) — совместимость и форматы версий.
- [Kolovatoff](https://github.com/Kolovatoff/lampa-desktop) — дополнительный настольный клиент Lampa.
- [Claude / Anthropic](https://www.anthropic.com/claude) — помощь в создании первоначального Windows-установщика и Tray; [NSIS](https://sourceforge.net/projects/nsis/) и контрибьюторы — упаковка.
- [OpenAI](https://openai.com/) — помощь в разработке, проверке и сборке; [7-Zip / Igor Pavlov](https://github.com/ip7z/7zip) — проверка архива Windows.
- [JetBrains / Kotlin](https://github.com/JetBrains/kotlin), [Android Developers](https://developer.android.com/), [LLVM](https://github.com/llvm/llvm-project) — инструменты и зависимости Android; [LinkeDOM / Andrea Giammarchi](https://github.com/WebReflection/linkedom) — тестирование JavaScript; [jsDelivr](https://www.jsdelivr.com/) — CDN.

[Android — архив исходников](https://raw.githubusercontent.com/phariqueee/lampa-plugins/main/android/CrabServer-TV-0.1.1-source.zip) · [Windows — исходник установщика](windows/installer.nsi) · [Сообщить о проблеме](https://github.com/phariqueee/lampa-plugins/issues)

Это независимые инструменты phariqueee. Оригинальные Lampa, CrabServer и TorrServer принадлежат их разработчикам. Лицензии компонентов включены в дистрибутивы.
