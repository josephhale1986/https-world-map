"""Browser tests with synthetic pins and a stubbed API. Never writes to Supabase.

Requires Python Playwright and Chromium. Run against a local static server:
  python -m http.server 8621 --bind 127.0.0.1
  python tests/map_smoke.py
"""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

BASE = os.environ.get("MAP_TEST_URL", "http://127.0.0.1:8621").rstrip("/") + "/"
PIN = "00000000-0000-4000-8000-000000000001"
MISSING = "00000000-0000-4000-8000-000000000099"
PINS = [
    dict(id=PIN, lat=51.50, lon=-0.12, place="London", country="GB", nickname="@TuxDog",
         sticker_code="TEST-1", created_at="2026-11-29T00:00:00Z"),
    dict(id="00000000-0000-4000-8000-000000000002", lat=48.86, lon=2.35,
         place="Paris", country="FR", nickname="javascript:bad",
         sticker_code=None, created_at="2026-11-28T00:00:00Z"),
]

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROMIUM_BIN"),
                                args=["--no-sandbox"])
    ctx = browser.new_context(viewport={"width":390,"height":844}, is_mobile=True,
                              has_touch=True, geolocation={"latitude":51.503247,"longitude":-0.12461,
                                                          "accuracy":10},
                              permissions=["geolocation"])
    page = ctx.new_page()
    errors = []
    uploads = []
    submits = []
    geocodes = []
    fail_gallery = [True]
    page.on("pageerror", lambda error: errors.append(str(error)))

    def api(route):
        req = route.request
        url = req.url
        def send(body):
            route.fulfill(json=body, headers={"Access-Control-Allow-Origin":"*",
                "Access-Control-Allow-Headers":"apikey, content-type"})
        if req.method == "OPTIONS":
            return send({})
        if "rest/v1/sticker_sightings?" in url:
            return send(PINS)
        if "rest/v1/sticker_photos?" in url:
            if "select=sighting_id,jpeg" in url:
                return send([{"sighting_id":photo["sighting"],"jpeg":photo["jpeg"]} for photo in uploads])
            if "select=sighting_id&" in url:
                return send([{"sighting_id":photo["sighting"]} for photo in uploads])
            if fail_gallery[0]:
                fail_gallery[0]=False
                return route.fulfill(status=503, headers={"Access-Control-Allow-Origin":"*"})
            assert "/rest/v1/sticker_photos?" in url and "sighting_id=eq." in url
            return send([{"id":PIN,"jpeg":photo["jpeg"]} for photo in uploads
                         if "sighting_id=eq."+photo["sighting"] in url])
        if "functions/v1/upload-sticker-photo" in url:
            uploads.append(req.post_data_json)
            return send({"message":"Photo added."})
        if "functions/v1/register-community" in url:
            submits.append(req.post_data_json)
            return send({"message":"Registered."})
        route.abort()

    def geocode(route):
        geocodes.append(route.request.url)
        route.fulfill(json={"city":"London","countryCode":"GB"},
                      headers={"Access-Control-Allow-Origin":"*"})

    ctx.route("https://*.supabase.co/**", api)
    ctx.route("https://api.bigdatacloud.net/**", geocode)
    ctx.route("https://tile.openstreetmap.org/**", lambda r:r.fulfill(status=204))
    local_leaflet = os.environ.get("MAP_TEST_LEAFLET_DIR")
    if local_leaflet:
        ctx.route("https://unpkg.com/leaflet@1.9.4/dist/leaflet.*",
                  lambda r:r.fulfill(path=Path(local_leaflet)/r.request.url.rsplit("/",1)[1]))
    page.goto(BASE + "?id=QR-123#pin=" + PIN)
    expect(page.locator("#count")).to_have_text("2")
    expect(page.locator("#sticker")).to_have_value("QR-123")
    expect(page.locator("#photo-title")).to_have_text("Photos — London")
    expect(page.locator("#photo-retry")).to_be_visible()
    page.locator("#photo-retry").click()
    expect(page.locator("#photo-list-status")).to_contain_text("No photos yet")
    expect(page.locator(".leaflet-popup a[href^='https://x.com/']")).to_have_attribute("href","https://x.com/TuxDog")
    expect(page.locator("#latest")).not_to_contain_text("javascript")
    expect(page.locator("#leaders")).to_contain_text("@tuxdog")
    page.evaluate("Object.defineProperty(navigator, 'clipboard', {value:{writeText:()=>Promise.reject('blocked')}})")
    page.locator("#copy-pin").click()
    expect(page.locator("#pin-link")).to_have_value(BASE + "#pin=" + PIN)
    expect(page.locator("#pin-link")).to_be_visible()

    data = page.evaluate("""() => {
      const c=document.createElement('canvas'); c.width=16;c.height=16;
      c.getContext('2d').fillRect(0,0,16,16);return Array.from(Uint8Array.from(atob(
        c.toDataURL('image/png').split(',')[1]), x=>x.charCodeAt(0)));
    }""")
    page.locator("#photo-file").set_input_files({"name":"synthetic.png",
         "mimeType":"image/png","buffer":bytes(data)})
    expect(page.locator("#photo-preview")).to_be_visible()
    expect(page.locator("#photo-upload")).to_be_disabled()
    page.locator("#photo-consent").check()
    page.locator("#photo-upload").click()
    expect(page.locator("#photo-list-status")).to_have_text("1 community photo")
    assert len(uploads)==1 and uploads[0]["sighting"]==PIN and uploads[0]["jpeg"].startswith("/9j/")
    page.locator("#photo-gallery button").click()
    expect(page.locator("#photo-viewer")).to_be_visible()
    page.locator("#photo-viewer-close").click()
    expect(page.locator("#photo-viewer")).to_be_hidden()
    page.locator("#photo-close").click()
    expect(page.locator("#photo-panel")).to_be_hidden()
    expect(page.locator("#tracks .track")).to_have_count(1)
    page.get_by_role("button", name="Show sticker in London").click()
    expect(page.locator("#photo-panel")).to_be_visible()
    expect(page.locator("#photo-meta")).to_contain_text("United Kingdom")
    expect(page.locator("#photo-meta a")).to_have_attribute("href","https://x.com/TuxDog")
    page.keyboard.press("Escape")
    expect(page.locator("#photo-panel")).to_be_hidden()
    page.locator("#map-country").select_option("FR")
    expect(page.locator("#mapstatus")).to_have_text("1 sticker report shown.")
    expect(page.locator("#tracks .track")).to_have_count(0)
    page.locator("#map-country").select_option("")
    page.locator("#with-photos").click()
    expect(page.locator("#with-photos")).to_have_attribute("aria-pressed","true")
    expect(page.locator("#mapstatus")).to_have_text("1 sticker report shown.")
    page.locator("#with-photos").click()
    expect(page.locator("#mapstatus")).to_have_text("2 sticker reports shown.")
    page.evaluate("map.setZoom(2)")
    expect(page.locator(".map-cluster")).to_have_count(1)
    assert page.evaluate("document.documentElement.scrollWidth") == 390

    page.locator("#autofill").check()
    page.locator("#gps").click()
    expect(page.locator("#place")).to_have_value("London")
    expect(page.locator("#country")).to_have_value("GB")
    assert len(geocodes)==1 and "latitude=51.5&longitude=-0.12" in geocodes[0]
    expect(page.locator("#submit")).to_be_disabled()
    assert not submits
    page.locator("#consent").check()
    page.locator("#nickname").fill("@LocalDog")
    page.locator("#submit").click()
    expect(page.locator("#status")).to_contain_text("Sticker registered")
    assert len(submits)==1 and submits[0]["nickname"]=="LocalDog"
    assert submits[0]["lat"]==51.50 and submits[0]["lon"]==-0.12
    assert submits[0]["sticker_code"]=="QR-123"
    page.goto(BASE + "#pin=" + MISSING)
    expect(page.locator("#mapstatus")).to_contain_text("no longer available")
    expect(page.locator("#photo-panel")).to_be_hidden()
    page.goto(BASE + "?scan=1&id=QR-456")
    expect(page.locator("#scan-intro")).to_be_visible()
    expect(page.locator("#sticker")).to_have_value("QR-456")
    assert page.evaluate("document.querySelector('#register').nextElementSibling.id") == "browse-map"
    expect(page.locator("header a")).to_have_attribute("href","https://httpsmarket.com")
    expect(page.locator("#draft-preview")).to_be_visible()
    expect(page.locator("#coords")).to_contain_text("51.5, -0.12")
    expect(page.locator("#submit")).to_be_disabled()
    assert len(submits)==1 and len(geocodes)==1
    denied=ctx.new_page()
    denied.add_init_script("""Object.defineProperty(navigator,'permissions',{value:{
      query:()=>Promise.resolve({state:'denied'})
    }}); window.gpsCalls=0;
    Object.defineProperty(navigator,'geolocation',{value:{getCurrentPosition:()=>window.gpsCalls++}});
    """)
    denied.goto(BASE + "?scan=1")
    expect(denied.locator("#scan-intro")).to_be_visible()
    expect(denied.locator("#draft-preview")).to_be_hidden()
    assert denied.evaluate("window.gpsCalls")==0
    assert len(submits)==1 and len(geocodes)==1
    assert not errors, errors
    print("PASS: mobile tracker, cluster, country and photo filters, track-to-pin drawer, QR, GPS privacy, X links, registration and photo flows")
    browser.close()
