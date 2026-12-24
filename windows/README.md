# CrabServer для Windows

Неофициальный установщик x64 от **phariqueee**, на базе оригинального [CrabServer](https://github.com/Sheinices/CrabServer).

[Скачать CrabServer Setup](https://raw.githubusercontent.com/phariqueee/lampa-plugins/main/windows/CrabServer-Setup.exe) · [Lampa Desktop](https://github.com/Kolovatoff/lampa-desktop/releases/tag/v1.9.0)

## Установка

1. Скачайте и запустите Setup. Выберите нужные параметры автозапуска и ярлыка.
2. Нажмите **Установить → Запустить CrabServer**.
3. Откройте веб-панель двойным щелчком по значку CrabServer в трее или по адресу `http://127.0.0.1:8090/`.
4. Установщик содержит ядро 0.4.0. Для обновления в веб-панели откройте **О сервере → Проверить обновления → Обновить сервер**.
5. Подключите Lampa по [основному гайду](../README.md#windows).

Установщик не подписан Authenticode. Если Windows предупреждает о неизвестном издателе, не отключайте защиту. Сверьте SHA-256 файла: `d7be0339f887618a66249601211e3146d34ded03c26376af0b8af03c2679857b`.

## Подключить телевизор

Оба устройства должны находиться в одной доверенной домашней сети. По умолчанию сервер доступен только на ПК. Завершите Tray и CrabServer, затем запустите сервер с сетевым доступом из PowerShell:

```powershell
& "$env:LOCALAPPDATA\Programs\CrabServer\CrabServer.exe" --lan --path "$env:LOCALAPPDATA\CrabServer"
```

В Lampa на ТВ выберите IP-адрес компьютера. Не открывайте порт 8090 в интернет и не запускайте два экземпляра с одним каталогом данных. [Документация CrabServer](https://github.com/Sheinices/CrabServer/blob/v0.4.0/docs/access.md).

## Исходники

[Сборка](build.py) · [NSIS](installer.nsi) · [Исходники CrabServer 0.4.0](https://github.com/Sheinices/CrabServer/releases/tag/v0.4.0) (GPL-3.0). Для сборки нужны Python 3.9+ и [NSIS](https://nsis.sourceforge.io/Download). Бинарный Tray включён в дистрибутив; его исходный код не предоставлен.

[Основной гайд](../README.md)
