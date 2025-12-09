interface City {
  name: string;
  country: string;
  imageUrl: string;
}

// Updated list of cities with local image paths
const europeanCities: City[] = [
  { name: 'Paris', country: 'France', imageUrl: '/images/cities/paris.jpg' },
  { name: 'Kutaisi', country: 'Georgia', imageUrl: '/images/cities/kutaisi.jpg' },
  { name: 'London', country: 'United Kingdom', imageUrl: '/images/cities/london.jpg' },
  { name: 'Amsterdam', country: 'Netherlands', imageUrl: '/images/cities/amsterdam.jpg' },
  { name: 'Prague', country: 'Czech Republic', imageUrl: '/images/cities/prague.jpg' },
  { name: 'Barcelona', country: 'Spain', imageUrl: '/images/cities/barcelona.jpg' },
];

// The component that renders the city cards
export default function CityShowcase() {
  return (
    <div className="grid grid-cols-2 md:grid-cols-3 gap-4 md:gap-6 mt-12">
      {europeanCities.map((city) => (
        <div key={city.name} className="relative group overflow-hidden rounded-lg shadow-lg cursor-pointer">
          <img
            src={city.imageUrl}
            alt={`A scenic view of ${city.name}`}
            className="w-full h-48 object-cover transform transition-transform duration-300 group-hover:scale-110"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent" />
          <div className="absolute bottom-0 left-0 p-4">
            <h3 className="text-white text-xl font-semibold">{city.name}</h3>
            <p className="text-white/80 text-sm">{city.country}</p>
          </div>
        </div>
      ))}
    </div>
  );
}