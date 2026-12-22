---
name: shopify-product-media
description: Builds or fixes Shopify product galleries with images, uploaded video, YouTube or Vimeo video and 3D models, with correct image sizes, variant images and no layout shift. Use when product images are blurry or heavy, the gallery jumps, the wrong image shows for a variant, video autoplays or blocks swiping, a 3D model or "view in your space" button does not work, or the first image loads late.
license: MIT
---

# Shopify product media

A product gallery is usually the largest part of the page and the LCP element. Most problems come from treating all media as images: wrong sizes, a video iframe that loads at once, or a slider that steals the swipe from a 3D model.

## 1. Learn the facts first

- Which media types do the products use? Count them per type. Many stores have only images, and code for models and video can then load on demand.
- Shape of the images: same ratio for all, or mixed? Mixed ratios in one slider cause jumps.
- Does each colour have several images? Shopify links one media item to each variant (`variant.featured_media`), not a group. Decide the grouping rule with the merchant.
- Where else is media shown: quick view, cards with a second image on hover, a zoom dialog?

## 2. Render each type

```liquid
{%- liquid
  assign current = product.selected_or_first_available_variant
  assign featured = current.featured_media | default: product.featured_media
-%}
<ul class="gallery">
  {%- for media in product.media -%}
    {%- liquid
      assign ratio = media.preview_image.aspect_ratio | default: 1
      if media.media_type == 'model'
        assign ratio = 1
      endif
    -%}
    <li data-media-id="{{ media.id }}" style="--ratio: {{ ratio }};" {% if media.id == featured.id %}data-current{% endif %}>
      {%- case media.media_type -%}
        {%- when 'image' -%}
          {%- if media.id == featured.id -%}
            {{ media | image_url: width: 1946 | image_tag: loading: 'eager', fetchpriority: 'high', sizes: '(min-width: 990px) 55vw, 100vw', widths: '550, 750, 1100, 1500, 1946' }}
          {%- else -%}
            {{ media | image_url: width: 1946 | image_tag: loading: 'lazy', sizes: '(min-width: 990px) 55vw, 100vw', widths: '550, 750, 1100, 1500, 1946' }}
          {%- endif -%}
        {%- when 'video' -%}
          {{ media | video_tag: controls: true, preload: 'none', image_size: '1100x' }}
        {%- when 'external_video' -%}
          <button type="button" data-load-video>
            {{ media.preview_image | image_url: width: 1100 | image_tag: loading: 'lazy' }}
            <span class="visually-hidden">{{ 'products.product.media.play_video' | t }}</span>
          </button>
          <template>{{ media | external_video_url: rel: 0 | external_video_tag }}</template>
        {%- when 'model' -%}
          <button type="button" data-load-model>
            {{ media.preview_image | image_url: width: 1100 | image_tag: loading: 'lazy' }}
            <span class="visually-hidden">{{ 'products.product.media.load_model' | t }}</span>
          </button>
          <template>{{ media | model_viewer_tag: reveal: 'interaction' }}</template>
      {%- endcase -%}
    </li>
  {%- endfor -%}
</ul>
```

```css
.gallery li { aspect-ratio: var(--ratio); }
.gallery img, .gallery video, .gallery iframe { width: 100%; height: 100%; object-fit: contain; }
```

- The space is reserved from the ratio before anything loads, so nothing jumps. Models have no ratio of their own, so they get a square.
- Only one image gets `fetchpriority`, and only when the product section is at the top of the page.
- `sizes` must match the layout. Check the real rendered width at three screen sizes, then set it. A thumbnail strip needs its own small `sizes`.
- `image_tag` uses the alt text from the admin. Empty alt text is a content gap. Report it, and do not fill it with the product title on every image.
- The YouTube or Vimeo iframe and the 3D viewer are put in the page only after a click, by moving the `template` content into the item. An iframe for each video in a gallery costs more than the images.

## 3. Load models and AR the documented way

Shopify provides the model viewer and the AR button through `Shopify.loadFeatures`. Copy the feature names and versions from the base theme or the current docs (at the time of writing the AR feature is `shopify-xr` version `1.0`), not from an old blog post. For the "view in your space" button, the theme adds the documented `data-shopify-xr` attributes with the model's media ID, and calls `ShopifyXR.addModels()` with the JSON of the models. Test AR on a real iPhone and a real Android phone. A desktop browser cannot show it.

## 4. Behaviour

- Only one video plays. Pause the others when the active slide changes: `video.pause()` for uploaded video, and the player's post-message API for an iframe, or remove the iframe.
- No autoplay with sound. If a short loop must play, it needs `muted` and `playsinline`, and a pause button.
- A slider must not catch the drag while a 3D model or video controls are active. Pause slider swipes when the pointer starts on those elements.
- Keyboard: thumbnails are buttons with names such as "Image 3 of 8". The current one has `aria-current="true"`.
- Zoom: open a dialog with a larger size of the same image, loaded on demand.

## 5. Variant images

On variant change, move to `current.featured_media.id`. Do not delete the other slides. If colours need groups of images, choose one clear rule with the merchant, for example a variant metafield with a list of file references, or one alt text pattern. Then test it on the product with the most colours. Rules based on alt text break as soon as someone edits the alt text for accessibility.

## 6. Source images

- Use one ratio per catalogue where possible, such as square or 4:5.
- Upload large enough for zoom, around 2000px on the long side is plenty for most layouts. `image_url` never makes an image larger than the upload, and stops at 5760px.
- Shopify converts formats and sizes on the CDN. Do not upload pre-shrunk images, and do not add an image compression app without measuring.
- Upload video in MP4. Shopify prepares streaming versions for `video_tag`.

## 7. Prove it

Test a product with one image, with many images, with a video, with a 3D model, and with a variant that has its own image. Check LCP and layout shift with throttled mobile in the browser tools. Swipe on a real phone. Tab through the gallery. Change the variant while a video plays.

## Report

List the media types handled, the `sizes` values with the layout they match, products missing alt text, how variant images are grouped, and what could only be tested on a real phone. Changes to product media or alt text in the admin need the user's approval.
