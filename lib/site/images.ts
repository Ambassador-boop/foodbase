/**
 * The photographs on the homepage.
 *
 * Three photographs of Nigerian dishes, all from Unsplash under the Unsplash
 * License, downloaded and re-encoded to 800 x 1000 WebP so each file is under
 * 120 KB. Nothing here is generated, and no dashboard screenshot is ever faked:
 * real product screenshots live in /public/screenshots and are added by the
 * owner at the end of the project.
 *
 * `id` is the Unsplash photo id, which is the last part of
 * https://unsplash.com/photos/<slug>-<id>. The owner should approve each one.
 */

export type SitePhoto = {
  /** Unsplash photo id. */
  id: string
  /** The person or kitchen credited by Unsplash. */
  photographer: string
  /** Where the file lives in this repo. */
  src: string
  /** What is actually in the photograph, for someone who cannot see it. */
  alt: string
  width: number
  height: number
}

export const photos: SitePhoto[] = [
  {
    id: 'PqG32DYCTM8',
    photographer: "Keesha's Kitchen",
    src: '/site/jollof-rice-grilled-fish.webp',
    alt: 'Jollof rice in a white dish with grilled fish, skewers and fresh vegetables.',
    width: 800,
    height: 1000,
  },
  {
    id: '0A03YQqU4CU',
    photographer: 'Tosan Dudun',
    src: '/site/egusi-soup.webp',
    alt: 'Two hands holding a bowl of egusi soup with assorted meats.',
    width: 800,
    height: 1000,
  },
  {
    id: 'kn_ANxnwCQ0',
    photographer: 'Femoree',
    src: '/site/eforiro-fufu.webp',
    alt: 'A white bowl of efo riro, green vegetable stew, beside a wrap of fufu.',
    width: 800,
    height: 1000,
  },
]

/** The credit line the footer carries. */
export const photoCredit = 'Photography from Unsplash contributors'
