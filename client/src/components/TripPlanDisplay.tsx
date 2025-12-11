import { jsPDF } from "jspdf";
import html2canvas from "html2canvas";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import TransportCard from "./TransportCard";
import ActivityCard from "./ActivityCard";
import CityRecommendationCard from "@/components/CityRecommendationCard";
import { useSavedTrips } from "@/hooks/useSavedTrips";
import { useToast } from "@/hooks/use-toast";
import type { TripResponse, TripRequest, SavedTrip } from "@shared/schema";
import { CheckCircle, Bookmark, Share, Download, MapPin, Clock, Euro, Calendar } from "lucide-react";
import { apiRequest } from "@/lib/queryClient";

interface TripPlanDisplayProps {
  tripResult: TripResponse;
  tripRequest?: TripRequest;
}

export default function TripPlanDisplay({ tripResult, tripRequest }: TripPlanDisplayProps) {
  const { saveTrip } = useSavedTrips();
  const { toast } = useToast();

  const handleSaveTrip = async () => {
    const saved: SavedTrip = saveTrip(tripResult);

    try {
      // Merge tripRequest data if available, as database requires these fields
      const payload = {
        ...saved,
        ...(tripRequest ? {
          origin: tripRequest.origin,
          duration: tripRequest.durationDays,
          budget: tripRequest.maxBudget,
          transportPreferences: tripRequest.transportPreference,
          interests: tripRequest.interests,
          departureDate: tripRequest.departureDate,
        } : {})
      };

      await apiRequest("POST", "/api/trips", payload);
      toast({
        title: "Trip Saved!",
        description: "Your itinerary is persisted locally and on the server."
      });
    } catch {
      toast({
        title: "Saved locally, but server failed",
        description: "Check your connection to sync later.",
        variant: "destructive"
      });
    }
  };

  const getCityImage = (city: string) => {
    const cityImages: Record<string, string> = {
      paris: "https://images.unsplash.com/photo-1549144511-f099e773c147?ixlib=rb-4.0.3&auto=format&fit=crop&w=400&h=300",
      london: "https://images.unsplash.com/photo-1513635269975-59663e0ac1ad?ixlib=rb-4.0.3&auto=format&fit=crop&w=400&h=300",
      rome: "https://images.unsplash.com/photo-1552832230-c0197dd311b5?ixlib=rb-4.0.3&auto=format&fit=crop&w=400&h=300",
      barcelona: "https://images.unsplash.com/photo-1539037116277-4db20889f2d4?ixlib=rb-4.0.3&auto=format&fit=crop&w=400&h=300",
      amsterdam: "https://images.unsplash.com/photo-1534351590666-13e3e96b5017?ixlib=rb-4.0.3&auto=format&fit=crop&w=400&h=300",
      prague: "https://images.unsplash.com/photo-1541849546-216549ae216d?ixlib=rb-4.0.3&auto=format&fit=crop&w=400&h=300",
      vienna: "https://images.unsplash.com/photo-1516550893923-42d28e5677af?ixlib=rb-4.0.3&auto=format&fit=crop&w=400&h=300",
      stockholm: "https://images.unsplash.com/photo-1509356843151-3e7d96241e11?ixlib=rb-4.0.3&auto=format&fit=crop&w=400&h=300"
    };
    return cityImages[city.toLowerCase()] || "https://images.unsplash.com/photo-1488646953014-85cb44e25828?ixlib=rb-4.0.3&auto=format&fit=crop&w=400&h=300";
  };

  const handleShareTrip = () => {
    const tripDataEncoded = btoa(JSON.stringify(tripResult));
    const baseUrl = window.location.origin;
    const shareableUrl = `${baseUrl}/shared-trip?data=${tripDataEncoded}`;

    navigator.clipboard.writeText(shareableUrl).then(() => {
      toast({
        title: "Trip URL Copied!",
        description: "The trip itinerary URL has been copied to your clipboard.",
      });
    }).catch(err => {
      toast({
        title: "Failed to Copy URL",
        description: "Could not copy the trip URL to your clipboard.",
        variant: "destructive",
      });
    });
  };

  // ====== NEW, IMPROVED PDF EXPORT FUNCTION ======
  const handleExportPdf = async () => {
    const tripPlanElement = document.getElementById("trip-plan-section");
    if (!tripPlanElement) {
      toast({
        title: "Export Failed",
        description: "Could not find the trip plan section to export.",
        variant: "destructive",
      });
      return;
    }

    // Get all the individual sections we marked with the new className
    const sectionsToExport = tripPlanElement.querySelectorAll<HTMLElement>('.pdf-export-section');

    toast({
      title: "Generating PDF...",
      description: "This may take a moment. Please wait.",
    });

    try {
      const pdf = new jsPDF({
        orientation: "portrait",
        unit: "pt",
        format: "a4",
      });

      const pdfWidth = pdf.internal.pageSize.getWidth();
      const margin = 20; // 20pt margin on each side
      const contentWidth = pdfWidth - margin * 2;
      let yPosition = margin; // Start position for the first element

      for (const section of Array.from(sectionsToExport)) {
        // Create a high-quality canvas for each section
        const canvas = await html2canvas(section, {
          scale: 2,
          useCORS: true,
          backgroundColor: '#ffffff',
          ignoreElements: (element) => element.tagName === 'IFRAME' || element.tagName === 'SCRIPT' || element.tagName === 'STYLE',
          logging: false,
        });

        const imgData = canvas.toDataURL("image/png");
        const imgWidth = canvas.width;
        const imgHeight = canvas.height;

        // Calculate the height of the image in the PDF to maintain aspect ratio
        const pdfImageHeight = (imgHeight * contentWidth) / imgWidth;

        // Check if the image fits on the current page, if not, add a new page
        if (yPosition + pdfImageHeight + margin > pdf.internal.pageSize.getHeight()) {
          pdf.addPage();
          yPosition = margin; // Reset position to the top of the new page
        }

        // Add the image to the PDF
        pdf.addImage(imgData, "PNG", margin, yPosition, contentWidth, pdfImageHeight);

        // Update the yPosition for the next element, adding a small gap
        yPosition += pdfImageHeight + 15;
      }

      pdf.save(`TravelfAI_Trip_to_${tripResult.tripDays[0].city}.pdf`);

      toast({
        title: "PDF Exported!",
        description: "Your trip itinerary has been downloaded as a PDF.",
      });

    } catch (err) {
      console.error("PDF Export Error:", err);
      toast({
        title: "Export Failed",
        description: "An unexpected issue occurred. Please try again.",
        variant: "destructive",
      });
    }
  };

  const shownCities = new Set<string>();

  return (
    <section id="trip-plan-section" className="space-y-6 animate-fade-in">
      {/* ====== ADDED CLASSNAME FOR PDF EXPORT ====== */}
      <Card className="shadow-material-2 pdf-export-section" style={{ backgroundColor: '#ffffff' }}>
        <CardHeader style={{ backgroundColor: '#ffffff' }}>
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <CheckCircle className="w-8 h-8 text-green-500" />
              <CardTitle className="text-3xl font-playfair">Your Perfect Trip</CardTitle>
            </div>
            <Button onClick={handleSaveTrip} className="bg-primary text-white hover:bg-primary/90">
              <Bookmark className="w-4 h-4 mr-2" />
              Save This Trip
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="rounded-lg p-4 text-center" style={{ backgroundColor: '#EFF6FF' }}>
              <MapPin className="w-6 h-6 text-primary mx-auto mb-2" />
              <div className="text-2xl font-bold text-primary">
                {new Set(tripResult.tripDays.map(day => day.city)).size}
              </div>
              <div className="text-sm text-primary">Cities</div>
            </div>
            <div className="rounded-lg p-4 text-center" style={{ backgroundColor: '#F0F0F0' }}>
              <Clock className="w-6 h-6 text-secondary mx-auto mb-2" />
              <div className="text-2xl font-bold text-secondary">{tripResult.tripDays.length}</div>
              <div className="text-sm text-secondary">Days</div>
            </div>
            <div className="bg-green-100 rounded-lg p-4 text-center" style={{ backgroundColor: '#D1FAE5' }}>
              <Euro className="w-6 h-6 text-green-600 mx-auto mb-2" />
              <div className="text-2xl font-bold text-green-700">€{tripResult.totalCost}</div>
              <div className="text-sm text-green-600">Total Cost</div>
            </div>
            <div className="bg-purple-100 rounded-lg p-4 text-center" style={{ backgroundColor: '#EDE9FE' }}>
              <Calendar className="w-6 h-6 text-purple-600 mx-auto mb-2" />
              <div className="text-2xl font-bold text-purple-700">
                {tripResult.tripDays.reduce((sum, day) => sum + day.activities.length, 0)}
              </div>
              <div className="text-sm text-purple-600">Activities</div>
            </div>
          </div>
        </CardContent>
      </Card>

      {tripResult.tripDays.map((day, index) => {
        const showRecommendation = !shownCities.has(day.city);
        if (showRecommendation) shownCities.add(day.city);

        return (
          // ====== ADDED CLASSNAME FOR PDF EXPORT ======
          <div key={day.day} className="space-y-4 pdf-export-section">
            {day.transport && (
              <TransportCard transport={day.transport} />
            )}

            <Card className="shadow-material-1 overflow-hidden" style={{ backgroundColor: '#ffffff' }}>
              <CardHeader className="text-white"
                style={{ background: 'linear-gradient(to right, #6366F1, #8183F7)' }}>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-2xl font-playfair">
                      Day {day.day} - {day.city.charAt(0).toUpperCase() + day.city.slice(1)}
                    </CardTitle>
                    <p className="text-primary-foreground/90">
                      {day.date}
                    </p>
                  </div>
                  <img
                    src={getCityImage(day.city)}
                    alt={`${day.city} cityscape`}
                    className="w-16 h-16 rounded-lg object-cover border-2 border-white/20"
                  />
                </div>
              </CardHeader>

              <CardContent className="p-6 space-y-4" style={{ backgroundColor: '#ffffff' }}>
                {day.activities.map((activity) => (
                  <ActivityCard
                    key={activity.id}
                    activity={activity}
                    city={day.city}
                  />
                ))}
                {tripRequest && showRecommendation && (
                  <CityRecommendationCard
                    cityName={day.city}
                    userInterests={tripRequest.interests}
                    budget={tripRequest.maxBudget}
                    duration={tripRequest.durationDays}
                  />
                )}
              </CardContent>
            </Card>
          </div>
        );
      })}

      <Card className="shadow-material-1" style={{ backgroundColor: '#ffffff' }}>
        <CardContent className="p-6">
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Button onClick={handleShareTrip} className="bg-primary text-white hover:bg-primary/90">
              <Share className="w-4 h-4 mr-2" />
              Share Trip
            </Button>
            <Button onClick={handleExportPdf} className="bg-green-500 text-white hover:bg-green-600">
              <Download className="w-4 h-4 mr-2" />
              Export PDF
            </Button>
          </div>
        </CardContent>
      </Card>
    </section>
  );
}