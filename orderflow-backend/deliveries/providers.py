from dataclasses import dataclass


@dataclass
class LogisticsBookingResult:
    provider: str
    is_live_api: bool
    gps_tracking_available: bool
    waybill_reference: str
    message: str


class BaseLogisticsProvider:
    code = "INTERNAL_RIDER"
    label = "In-House Dispatch Rider"

    def book_shipment(self, delivery) -> LogisticsBookingResult:
        return LogisticsBookingResult(
            provider=self.code,
            is_live_api=False,
            gps_tracking_available=False,
            waybill_reference=delivery.external_provider_ref or delivery.delivery_number,
            message=(
                "Manual dispatch active. Live GPS tracking is not enabled without an "
                "authorized third-party logistics API integration."
            ),
        )


class GigLogisticsAdapter(BaseLogisticsProvider):
    code = "GIG_LOGISTICS"
    label = "GIG Logistics (3PL Adapter)"


class KwikDeliveryAdapter(BaseLogisticsProvider):
    code = "KWIK"
    label = "Kwik Delivery (3PL Adapter)"


class GokadaAdapter(BaseLogisticsProvider):
    code = "GOKADA"
    label = "Gokada (3PL Adapter)"


LOGISTICS_ADAPTERS = {
    "INTERNAL_RIDER": BaseLogisticsProvider(),
    "GIG_LOGISTICS": GigLogisticsAdapter(),
    "KWIK": KwikDeliveryAdapter(),
    "GOKADA": GokadaAdapter(),
}


def get_logistics_adapter(provider_type: str) -> BaseLogisticsProvider:
    return LOGISTICS_ADAPTERS.get(provider_type, BaseLogisticsProvider())
