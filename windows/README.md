# CrabServer для Windows

Неофициальный установщик x64 от **[phariqueee](https://github.com/phariqueee)** на базе оригинального [CrabServer](https://github.com/Sheinices/CrabServer).

[Скачать CrabServer Setup 0.4.5.1](https://github.com/phariqueee/lampa-plugins/releases/download/tv-v1.0.5/CrabServer-Windows-Setup-0.4.5.1.exe) · [Lampa Desktop](https://github.com/Kolovatoff/lampa-desktop/releases/tag/v1.9.0)

## Установка

1. Скачайте и запустите Setup. Выберите нужные параметры автозапуска и ярлыка.
2. Нажмите **Установить → Запустить CrabServer**.
3. Откройте веб-панель двойным щелчком по значку CrabServer в трее или по адресу `http://127.0.0.1:8090/`.
4. Установщик содержит ядро 0.4.5. Если CrabServer уже установлен, сначала проверьте штатное обновление в веб-панели. Setup пригодится для новой установки или если штатное обновление не сработало.
5. Подключите Lampa по [основному гайду](https://github.com/phariqueee/lampa-plugins/tree/lampa-plugin). Если при первом запуске найдены CrabServer и TorrServer, выберите нужный сервер; явно выбранный адрес сохранится.

Установщик не подписан Authenticode. Не отключайте защиту Windows. Сверьте SHA-256 файла: `b61bb717845f21c7b53c0d92053baae1c9ad9d4bb5f8874e2b27bf043179e1e6`.

## Подключить телевизор

Оба устройства должны находиться в одной доверенной домашней сети. По умолчанию сервер доступен только на ПК. Завершите Tray и CrabServer, затем запустите сервер с сетевым доступом из PowerShell:

```powershell
& "$env:LOCALAPPDATA\Programs\CrabServer\CrabServer.exe" --lan --path "$env:LOCALAPPDATA\CrabServer"
```

В Lampa на ТВ выберите IP-адрес компьютера. Запускать локальный CrabServer на телевизоре не нужно. Не открывайте порт 8090 в интернет и не запускайте два экземпляра с одним каталогом данных.

## Проверка безопасности релизов

Для новых релизов проверка финальных файлов в VirusTotal является обязательным этапом. Ссылки на отчёты приводятся в описании релиза. Результаты проверки относятся к конкретным SHA-256 файлов и не являются гарантией безопасности.

## Исходники

[Исходники установщика 0.4.5.1](https://github.com/phariqueee/lampa-plugins/releases/download/tv-v1.0.5/CrabServer-Windows-Setup-0.4.5.1-source.zip) · [Исходники CrabServer 0.4.5](https://github.com/Sheinices/CrabServer/releases/tag/v0.4.5) (GPL-3.0). Для сборки нужны Python 3.9+ и [NSIS](https://nsis.sourceforge.io/Download). Бинарный Tray включён в дистрибутив; его исходный код не предоставлен.

[Основной гайд](https://github.com/phariqueee/lampa-plugins) · [Контрольные суммы](https://github.com/phariqueee/lampa-plugins/releases/download/tv-v1.0.5/SHA256SUMS)
