# 🦀 CrabServer TV 0.1.1

**Разработчик оболочки: [phariqueee](https://github.com/phariqueee).** Оригинальное Rust-ядро CrabServer 0.4.0 и логотип: [Sheinices](https://github.com/Sheinices/CrabServer). Неофициальное приложение для Android TV / Google TV, Android 7 и новее.

## Скачать

| ABI (архитектура ОС) | Размер | APK |
| --- | ---: | --- |
| **Universal (все четыре ABI)** | **51,1 МБ** | **[Универсальный APK](https://github.com/phariqueee/lampa-plugins/releases/download/tv-v0.1.1/CrabServer-TV-0.1.1-universal.apk)** |
| arm64-v8a | 13,22 МБ | [ARM64](https://raw.githubusercontent.com/phariqueee/lampa-plugins/main/android/CrabServer-TV-0.1.1-arm64-v8a.apk) |
| armeabi-v7a | 11,93 МБ | [ARMv7](https://raw.githubusercontent.com/phariqueee/lampa-plugins/main/android/CrabServer-TV-0.1.1-armeabi-v7a.apk) |
| x86 | 14,32 МБ | [x86](https://raw.githubusercontent.com/phariqueee/lampa-plugins/main/android/CrabServer-TV-0.1.1-x86.apk) |
| x86_64 | 14,03 МБ | [x86_64](https://raw.githubusercontent.com/phariqueee/lampa-plugins/main/android/CrabServer-TV-0.1.1-x86_64.apk) |

Если не знаете архитектуру устройства, выберите универсальный APK. [Страница официального релиза проекта 0.1.1](https://github.com/phariqueee/lampa-plugins/releases/tag/tv-v0.1.1).

[SHA-256](SHA256SUMS) · [Архив исходников](https://raw.githubusercontent.com/phariqueee/lampa-plugins/main/android/CrabServer-TV-0.1.1-source.zip) · [Плагин Lampa и Windows-установщик](../README.md)

Отпечаток сертификата подписи APK (SHA-256): `cb5fe35923e2f5b78253c1eb1a6c55978199ee90f19d7b084869dfac7e04193c`.

## Установка и использование

1. Выберите APK для архитектуры телевизора. Обычно ARM64, на 32-битных ТВ — ARMv7; можно проверить через ADB: `adb shell getprop ro.product.cpu.abilist`.
2. Перенесите файл на устройство и установите через доверенный файловый менеджер. Разрешение на уведомления полезно для видимого статуса фоновой службы.
3. Для сервера на ТВ нажмите «Запустить CrabServer». Порт 8090 по умолчанию; если занят TorrServe, выберите например 8092.
4. Для поиска серверов ПК/планшета запускать локальное ядро необязательно. Нажмите «Обновить список», затем в Lampa с установленным плагином «Найти сервер сейчас» → «Выбрать сервер».
5. Доступ из домашней сети включайте только в доверенной сети: сервер будет доступен без пароля. По умолчанию он слушает только loopback.
6. В разделе «Обновления» при открытии автоматически проверяется публичная версия. При появлении новой версии нажмите «Скачать». Установка обновления подтверждается пользователем на Android.
7. Для фоновой работы не останавливайте службу и поиск. Автозапуск после включения ТВ можно включить отдельно.

Нативный поиск проверяет частный IPv4-сегмент Wi-Fi/Ethernet (до 254 адресов на порту 8090), а также loopback. Срабатывает при открытии, смене сети, по кнопке и примерно каждые 90 секунд пока служба работает. Перенаправления HTTP и передача учётных данных исключены. Локальный список для плагина: GET http://127.0.0.1:8091/discovery (JSON protocol 1). Запрос читает список, но не запускает сканирование.

## Оптимизация и проверка

В ABI-сборках включена только библиотека нужной архитектуры. LLVM удаляет неиспользуемые статические/отладочные символы; все исполняемые ELF-сегменты, загружаемые секции, динамические и JNI-символы проверены. Меньший APK экономит место; использование памяти при воспроизведении определяется ядром и ресурсами устройства. В состоянии ожидания рабочие потоки завершаются, интерфейс обновляет только изменённые надписи.

11 проверок сети и 26 проверок обновлений прошли. Версия 0.1.0 реально проверена на Android TV — найдено три сервера. 0.1.1 собрана, подписана и успешно проверена разработчиком непосредственно на телевизоре.

## Сборка из исходников

Распакуйте [архив исходников](https://raw.githubusercontent.com/phariqueee/lampa-plugins/main/android/CrabServer-TV-0.1.1-source.zip). Он включает Java-оболочку, точный исходный код оригинального ядра, лицензии, сценарий сборки и тесты.

Потребуются JDK 17, Android SDK Platform 36, Build Tools 36.0.0, zip/unzip. Официальный [CrabServerKit.aar 0.4.0](https://github.com/Sheinices/CrabServer/releases/download/v0.4.0/CrabServerKit.aar) и [Kotlin stdlib 2.2.21](https://repo.maven.apache.org/maven2/org/jetbrains/kotlin/kotlin-stdlib/2.2.21/kotlin-stdlib-2.2.21.jar). Следуйте README внутри архива. Для оптимизированной сборки используйте LLVM 19 или llvm-strip из NDK (`LLVM_STRIP`). Закрытый ключ разработчика не входит в исходники.

Манифест проверки обновлений — [update.json](update.json). Содержит только versionCode и versionName; URL скачивания составляется из фиксированного пути проекта и ABI.

## Авторы

- **[phariqueee](https://github.com/phariqueee)** — разработчик оболочки и интеграции с Lampa.
- [Sheinices / CrabServer](https://github.com/Sheinices/CrabServer) — Rust-ядро и [оригинальный логотип](https://github.com/Sheinices/CrabServer/blob/v0.4.0/web/favicon.png), GPL-3.0.
- [JetBrains Kotlin](https://github.com/JetBrains/kotlin) — стандартная библиотека.
- [Android Developers](https://developer.android.com/) — Android API и инструменты; [LLVM](https://github.com/llvm/llvm-project) — оптимизация размера.
- [OpenAI](https://openai.com/) — помощь в разработке и проверке.

[Лицензия GPL-3.0](LICENSE). Лицензии зависимостей включены в APK и исходники.
