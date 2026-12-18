from __future__ import annotations

import argparse
from io import BytesIO
from pathlib import Path

from PIL import Image, ImageOps
from pypdf import PdfReader


PROPERTY_PAGE_SLUGS = [
    "shenyang",
    "tianjin",
    "beijing",
    "dalian",
    "guiyang",
    "changsha",
    "yinchuan",
    "lanzhou",
    "lasa",
    "hangzhou",
    "nanjing",
    "suzhou",
    "xiamen",
    "taibei",
    "chongqing",
    "chengdu",
    "shenzhen",
    "guangzhou",
    "sanya",
    "hongkong",
    "macau",
    "shanghai",
    "diaoyu",
]

MORTGAGE_PAGE_ORDER = [
    "tianjin",
    "shenyang",
    "beijing",
    "dalian",
    "lanzhou",
    "changsha",
    "guiyang",
    "yinchuan",
    "lasa",
    "nanjing",
    "xiamen",
    "suzhou",
    "taibei",
    "hangzhou",
    "chengdu",
    "chongqing",
    "shenzhen",
    "shenzhen",
    "sanya",
    "diaoyu",
    "shanghai",
    "macau",
    "hongkong",
]

INVESTMENT_PAGE_SLUGS = [
    "nuclear",
    "construction",
    "continental-transport",
    "television",
    "aviation-transport",
    "wastewater",
    "ocean-transport",
]

MONEY_PAGE_SLUGS = ["5000", "2000", "1000", "500", "200", "100"]


def first_image(page) -> Image.Image:
    images = list(page.images)
    if not images:
        raise ValueError(f"No embedded image on page {page.page_number}")
    return Image.open(BytesIO(images[0].data)).convert("RGB")


def save_webp(image: Image.Image, destination: Path, max_edge: int, quality: int) -> None:
    image.thumbnail((max_edge, max_edge), Image.Resampling.LANCZOS)
    destination.parent.mkdir(parents=True, exist_ok=True)
    image.save(destination, "WEBP", quality=quality, method=6)


def extract_pages(
    pdf_path: Path,
    destination: Path,
    slugs: list[str],
    prefix: str,
    max_edge: int = 1000,
) -> None:
    reader = PdfReader(str(pdf_path))
    if len(reader.pages) != len(slugs):
        raise ValueError(
            f"{pdf_path.name}: expected {len(slugs)} pages, found {len(reader.pages)}"
        )
    for page, slug in zip(reader.pages, slugs, strict=True):
        save_webp(
            first_image(page),
            destination / f"{prefix}-{slug}.webp",
            max_edge=max_edge,
            quality=86,
        )


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("source_dir")
    parser.add_argument("output_dir")
    args = parser.parse_args()

    source = Path(args.source_dir)
    output = Path(args.output_dir)
    output.mkdir(parents=True, exist_ok=True)

    map_reader = PdfReader(str(source / "地图.pdf"))
    board = first_image(map_reader.pages[0])
    save_webp(board, output / "board-map.webp", max_edge=2600, quality=90)
    save_webp(board, output / "board-map-small.webp", max_edge=1200, quality=84)

    extract_pages(
        source / "资产.pdf",
        output / "properties",
        PROPERTY_PAGE_SLUGS,
        "property",
        max_edge=940,
    )
    extract_pages(
        source / "投资项目.pdf",
        output / "investments",
        INVESTMENT_PAGE_SLUGS,
        "investment",
        max_edge=940,
    )

    mortgage_reader = PdfReader(str(source / "抵押资产.pdf"))
    mortgage_destination = output / "mortgages"
    mortgage_destination.mkdir(parents=True, exist_ok=True)
    for page, slug, number in zip(
        mortgage_reader.pages[:23],
        MORTGAGE_PAGE_ORDER,
        range(1, 24),
        strict=True,
    ):
        if number == 18:
            continue
        save_webp(
            first_image(page),
            mortgage_destination / f"mortgage-{slug}.webp",
            max_edge=720,
            quality=84,
        )
    save_webp(
        first_image(mortgage_reader.pages[23]),
        output / "investment-mortgage-back.webp",
        max_edge=720,
        quality=84,
    )

    extract_pages(
        source / "钱.pdf",
        output / "money",
        MONEY_PAGE_SLUGS,
        "money",
        max_edge=640,
    )

    event_reader = PdfReader(str(source / "运气卡+新闻卡.pdf"))
    event_destination = output / "events"
    event_destination.mkdir(parents=True, exist_ok=True)
    event_names = [
        "news-back",
        "news-manage-badly",
        "lucky-back",
        "lucky-jiuzhaigou",
        "lucky-invoice",
    ]
    for page, name in zip(event_reader.pages, event_names, strict=True):
        save_webp(
            first_image(page),
            event_destination / f"{name}.webp",
            max_edge=720,
            quality=84,
        )

    tile_card_destination = output / "tile-cards"
    tile_card_destination.mkdir(parents=True, exist_ok=True)
    for source_directory in (output / "properties", output / "investments"):
        for source_image in source_directory.glob("*.webp"):
            with Image.open(source_image) as image:
                tile_face = ImageOps.pad(
                    image.convert("RGB"),
                    (256, 384),
                    method=Image.Resampling.LANCZOS,
                    color=(243, 229, 184),
                    centering=(0.5, 0.5),
                )
                tile_face.save(
                    tile_card_destination / source_image.name,
                    "WEBP",
                    quality=86,
                    method=6,
                )

    print(f"Extracted game assets into {output}")


if __name__ == "__main__":
    main()
