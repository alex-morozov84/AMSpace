# Подключение AMSpace к AMCore

AMSpace использует точки подключения AMCore v0.16.0. Это позволяет проверять состав продукта отдельно при следующих обновлениях.

- Режимы регистрации и создания организации задаёт `packages/shared/src/config/product-access.json`. Допуск к административной сессии проверяет `apps/api/src/product/staff-admission.ts`. При каждой операции сохраняются [проверки приложений](application-open-permissions.md).
- Состав API и worker задаёт `apps/api/src/product/modules.ts`. Схемы экспортирует `packages/shared/src/schemas/product.ts`. Операции и загрузки проверяет `apps/api/test/product/openapi.ts`.
- Переводы добавляет каталог `apps/web/messages/product`. Профили и разрешённые действия стенда задают `scripts/stand/product-preview.mjs` и `product-setup.mjs`.
- Код организации сохраняет защиту ролей, приглашения на портал и проверку версии прав в транзакции. Каталог заданий сохраняет обработку фотографий и вложений. При каждом обновлении сверяйте эти изменения с предыдущей версией продукта.
