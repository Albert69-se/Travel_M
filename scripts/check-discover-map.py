"""Discover controls, real Google Maps, responsive workspace and simulated GPS QA."""
import sys
from playwright.sync_api import sync_playwright

base = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:5174'
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/Applications/Brave Browser.app/Contents/MacOS/Brave Browser', headless=True)
    context = browser.new_context(permissions=['geolocation'], geolocation={'latitude': 18.7883, 'longitude': 98.9853, 'accuracy': 18})
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    for width in [1440, 768, 390, 320]:
        page.set_viewport_size({'width': width, 'height': 844})
        page.goto(base + '/discover')
        frame = page.frame_locator('iframe[title="Discover places"]')
        frame.locator('.place-row').first.wait_for()
        frame.get_by_role('button', name='Next page', exact=True).click()
        assert frame.locator('[aria-current="page"]').inner_text() == '2'
        for _ in range(3):
            frame.get_by_role('button', name='Next page', exact=True).click()
        assert frame.locator('[aria-current="page"]').inner_text() == '5'
        assert frame.locator('#pagination').evaluate('el => el.scrollWidth <= el.clientWidth'), 'pagination overflows'
        assert frame.locator('#province').evaluate('el => parseInt(getComputedStyle(el).paddingRight) >= 40')
        page.wait_for_timeout(700)
        frame.locator('#pagination').scroll_into_view_if_needed()
        page.screenshot(path=f'/tmp/discover-pagination-{width}.png')
        frame.locator('#map-mode').click()
        frame.locator('.catalog-marker').first.wait_for(timeout=20000)
        assert frame.locator('.catalog-marker').count() < 40, 'regional markers are crowded'
        assert not frame.locator('.listing').is_visible()
        assert frame.locator('#satellite-type').get_attribute('aria-pressed') == 'true'
        assert frame.locator('body').evaluate('el => el.scrollWidth <= innerWidth')
        if width <= 720:
            assert page.locator('iframe').evaluate('el => getComputedStyle(el).position') == 'fixed'
            map_height = frame.locator('#map').evaluate('el => el.getBoundingClientRect().height')
            assert map_height > 450, map_height
            frame.locator('#map-filters').click()
            frame.locator('#province').select_option('Chiang Rai Province')
            frame.locator('#query').fill('zzzz-no-place')
            frame.locator('#map-caption').get_by_text('No places match', exact=False).wait_for()
            frame.locator('#clear-filters').click()
            frame.locator('#map-filters').click()
        frame.locator('#roadmap-type').click()
        assert frame.locator('#roadmap-type').get_attribute('aria-pressed') == 'true'
        frame.locator('#satellite-type').click()
        page.wait_for_timeout(800)
        page.screenshot(path=f'/tmp/discover-map-{width}.png')
        # A group opens a local view rather than creating hundreds of red pins.
        frame.locator('.catalog-marker.is-cluster').first.click()
        page.wait_for_timeout(800)
        singles = frame.locator('.catalog-marker:not(.is-cluster)')
        for _ in range(6):
            if singles.count() or frame.locator('[data-map-preview]').count():
                break
            frame.locator('.catalog-marker.is-cluster').first.click()
            page.wait_for_timeout(800)
        if frame.locator('[data-map-preview]').count():
            frame.locator('[data-map-preview]').first.click()
        else:
            singles.first.click()
        frame.locator('#map-preview').wait_for(state='visible')
        assert not frame.locator('#details').is_visible()
        name = frame.locator('#map-preview h2').inner_text()
        page.screenshot(path=f'/tmp/discover-preview-{width}.png')
        frame.locator('[data-map-details]').click()
        assert frame.locator('.detail-title').inner_text() == name
        frame.locator('#back-results').click()
        assert not frame.locator('#details').is_visible()
        assert frame.locator('#map-preview').is_visible()
        frame.locator('.preview-close').click()
        frame.locator('#locate-map').click()
        frame.locator('#location-status').get_by_text('Live location', exact=False).wait_for(timeout=15000)
        assert '18 m' in frame.locator('#location-status').inner_text()
        assert frame.locator('#stop-location').is_visible()
        context.set_geolocation({'latitude': 18.79, 'longitude': 98.99, 'accuracy': 1500})
        frame.locator('#location-status').get_by_text('approximate', exact=False).wait_for(timeout=10000)
        frame.locator('#locate-map').click()
        frame.locator('#stop-location').click()
        assert not frame.locator('#location-status').is_visible()
        context.set_geolocation({'latitude': 18.7883, 'longitude': 98.9853, 'accuracy': 18})
        frame.locator('#fit-map').click()
        frame.locator('#back-results').click()
        assert frame.locator('.listing').is_visible()
        assert frame.locator('#status').inner_text().startswith('Showing ')
        assert frame.locator('[aria-current="page"]').inner_text() == ('5' if width > 720 else '1')
        print(f'PASS {width}px: select inset, pagination, map containment, clusters, satellite, preview/details, GPS update/recenter/stop, return to browse', flush=True)
    # Exercise a real browser permission rejection separately from granted GPS.
    context.clear_permissions()
    frame.locator('#map-mode').click()
    frame.locator('#locate-map').click()
    frame.locator('#location-status').get_by_text('permission denied', exact=False).wait_for(timeout=15000)
    assert not frame.locator('#locate-map').is_disabled()
    assert not frame.locator('#stop-location').is_visible()
    print('PASS denied location gives actionable retry feedback', flush=True)
    # A failed provider must leave both browsing and recovery usable.
    failure = context.new_page()
    failure.set_viewport_size({'width': 390, 'height': 844})
    failure.on('pageerror', lambda error: errors.append(str(error)))
    failure.route('**/maps/api/js?*', lambda route: route.abort())
    failure.goto(base + '/discover')
    fallback = failure.frame_locator('iframe[title="Discover places"]')
    fallback.locator('.place-row').first.wait_for()
    fallback.locator('#map-mode').click()
    fallback.locator('#map-error').wait_for(state='visible', timeout=15000)
    assert 'could not load' in fallback.locator('#map-error-copy').inner_text()
    fallback.locator('#browse-fallback').click()
    assert fallback.locator('.listing').is_visible()
    fallback.locator('#map-mode').click()
    fallback.locator('#map-error').wait_for(state='visible', timeout=15000)
    failure.unroute('**/maps/api/js?*')
    fallback.locator('#retry-map').click()
    fallback.locator('.catalog-marker').first.wait_for(timeout=20000)
    print('PASS map-provider failure preserves browsing and retry recovers the real map', flush=True)
    assert not errors, errors
    browser.close()
