const DESKTOP_BACKDROP = "/images/backdrop/twiggy-background.webp";
const TABLET_BACKDROP = "/images/backdrop/twiggy-background-tablet.webp";
const PHONE_BACKDROP = "/images/backdrop/twiggy-background-phone.webp";

/**
 * Fixed illustrated Twiggy Genie backdrop from the original UI prototype ZIP.
 * Mounted strictly inside DiscoverView's isolated stacking context so Menu,
 * Cart, Orders, Profile, and other protected screens remain unaffected.
 */
export function TwiggyBackdrop() {
  return (
    <div aria-hidden="true" className="twiggy-backdrop">
      <picture className="twiggy-backdrop__picture">
        <source media="(max-aspect-ratio: 9 / 16)" srcSet={PHONE_BACKDROP} />
        <source
          media="(max-aspect-ratio: 4 / 5) and (max-width: 1024px)"
          srcSet={TABLET_BACKDROP}
        />
        <img
          src={DESKTOP_BACKDROP}
          alt=""
          width={1672}
          height={941}
          decoding="async"
          className="twiggy-backdrop__image"
        />
      </picture>
      <div className="twiggy-backdrop__wash" />
      <div className="twiggy-backdrop__veil" />
    </div>
  );
}
