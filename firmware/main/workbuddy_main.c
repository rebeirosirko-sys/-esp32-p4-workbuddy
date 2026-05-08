#include <stdio.h>
#include <string.h>
#include "sdkconfig.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "freertos/queue.h"
#include "driver/gpio.h"
#include "esp_log.h"
#include "tinyusb.h"
#include "tinyusb_default_config.h"
#include "tinyusb_cdc_acm.h"

static const char *TAG = "btn_bridge";

#define BUTTON_GPIO     GPIO_NUM_7
#define BUTTON_PRESSED  0
#define DEBOUNCE_MS     200
#define CDC_PORT        TINYUSB_CDC_ACM_0

static QueueHandle_t btn_queue;
static bool usb_ready;

static void IRAM_ATTR button_isr_handler(void *arg)
{
    uint32_t gpio_num = (uint32_t)arg;
    xQueueSendFromISR(btn_queue, &gpio_num, NULL);
}

static void button_task(void *arg)
{
    uint32_t io_num;
    while (1) {
        if (xQueueReceive(btn_queue, &io_num, portMAX_DELAY)) {
            vTaskDelay(pdMS_TO_TICKS(DEBOUNCE_MS));
            if (gpio_get_level(io_num) != BUTTON_PRESSED) {
                continue;
            }
            const char *msg =
                "{\"event\":\"button_press\",\"button\":\"gpio7\",\"action\":\"weather\"}\n";

            /* Send JSON via USB OTG CDC (with 100ms timeout) */
            tinyusb_cdcacm_write_queue(CDC_PORT,
                (const uint8_t *)msg, strlen(msg));
            esp_err_t err = tinyusb_cdcacm_write_flush(CDC_PORT,
                pdMS_TO_TICKS(100));
            if (err != ESP_OK) {
                ESP_LOGW(TAG, "CDC flush: %s", esp_err_to_name(err));
            }

            /* Also log via USB Serial JTAG for debugging */
            printf("%s", msg);
            fflush(stdout);
            ESP_LOGI(TAG, "Button pressed, JSON sent");
        }
    }
}

static void line_state_changed_cb(int itf, cdcacm_event_t *event)
{
    usb_ready = (event->line_state_changed_data.dtr == 1);
    ESP_LOGI(TAG, "CDC DTR=%d (ready=%d)",
             event->line_state_changed_data.dtr, usb_ready);
}

void app_main(void)
{
    /* ---- GPIO button ---- */
    gpio_config_t io_conf = {
        .intr_type    = GPIO_INTR_NEGEDGE,
        .mode         = GPIO_MODE_INPUT,
        .pin_bit_mask = (1ULL << BUTTON_GPIO),
        .pull_up_en   = 1,
        .pull_down_en = 0,
    };
    gpio_config(&io_conf);

    btn_queue = xQueueCreate(10, sizeof(uint32_t));
    xTaskCreate(button_task, "btn_task", 3072, NULL, 10, NULL);

    gpio_install_isr_service(0);
    gpio_isr_handler_add(BUTTON_GPIO, button_isr_handler, (void *)BUTTON_GPIO);

    /* ---- USB OTG CDC ---- */
    ESP_LOGI(TAG, "Init TinyUSB CDC...");
    const tinyusb_config_t tusb_cfg = TINYUSB_DEFAULT_CONFIG();
    ESP_ERROR_CHECK(tinyusb_driver_install(&tusb_cfg));

    tinyusb_config_cdcacm_t acm_cfg = {
        .cdc_port = CDC_PORT,
        .callback_rx = NULL,
        .callback_rx_wanted_char = NULL,
        .callback_line_state_changed = NULL,
        .callback_line_coding_changed = NULL,
    };
    ESP_ERROR_CHECK(tinyusb_cdcacm_init(&acm_cfg));
    ESP_ERROR_CHECK(tinyusb_cdcacm_register_callback(
        CDC_PORT,
        CDC_EVENT_LINE_STATE_CHANGED,
        &line_state_changed_cb));

    ESP_LOGI(TAG, "Ready. Waiting for button on GPIO%d...", BUTTON_GPIO);

    while (1) {
        vTaskDelay(pdMS_TO_TICKS(10000));
    }
}
