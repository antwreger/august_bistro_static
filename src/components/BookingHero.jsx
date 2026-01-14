export function BookingHero() {
  return (
    <section className="booking-hero">
      <img src={new URL('./images/table.jpg', import.meta.url).href} loading="lazy" className="booking-img" alt="August Bistro interiör" />
    </section>
  );
}

export default BookingHero;