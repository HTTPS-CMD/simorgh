"""Written by docs/brand/build.py. Change the drawing there."""


def mark_svg(ink, accent) -> bytes:
    head = "M4 27C5.5 15 15 7 26.5 7C38 7 46.5 15.5 46.5 26C46.5 38 36.5 42 36.5 52V61H22.5V52C22.5 48.5 23 46 23.8 43.8C17.5 43 12 39.5 9.5 34H21L26 28.5L21 23H11C8.2 23 5.8 24.5 4 27ZM35.60 17.80L33.80 20.92L30.20 20.92L28.40 17.80L30.20 14.68L33.80 14.68Z"
    crest = "M43 9C50 9 56.5 6 60.5 1C62.5 10 57.5 17.5 49.2 18.7C47.8 15 45.7 11.7 43 9ZM50.3 22.5C55.3 22.3 60 20 63 16C64 24.5 58.5 31.5 50 32.5C50.6 29.2 50.7 25.8 50.3 22.5ZM48.7 36.5C52.8 35.7 56.5 33.6 59 30.5C60 39 53 45.5 42 48C42.7 44 46.7 40.8 48.7 36.5Z"
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><path fill="{ink}" fill-rule="evenodd" d="{head}"/>'
            f'<path fill="{accent}" d="{crest}"/></svg>').encode()
