// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { FarmVoiceAssistant } from "../../src/components/FarmVoiceAssistant.tsx";
import { expectNoAxeViolations } from "./axeHelper.ts";
import { jsonResponse } from "./fetchHelper.ts";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("FarmVoiceAssistant Tamil and English interaction", () => {
  it("submits Tamil sample query and renders assistant reply and booking steps", async () => {
    vi.spyOn(globalThis, "fetch").mockReturnValue(
      jsonResponse({
        ai_mode: "fallback",
        language: "ta",
        detected_district: "Thanjavur",
        reply: "தஞ்சாவூர் பகுதிக்கு அருகில் நெல் அறுவடை இயந்திரம் தயாராக உள்ளது.",
        booking_steps: [
          "கீழே உள்ள பொருத்தமான இயந்திரத்தைத் தேர்ந்தெடுக்கவும்.",
          "தேதி மற்றும் நேரத்தைத் தேர்வு செய்யவும்.",
          "முன்பதிவு அனுப்பவும்.",
        ],
        equipment: [
          {
            id: 19,
            name: "Kubota DC-70G Track Combine Harvester",
            tamil_name: "குபோட்டா கம்பைன் நெல் அறுவடை இயந்திரம்",
            category_name: "Harvesting",
            district: "Thanjavur",
            town: "Thanjavur",
            distance_km: 19.6,
            price_per_hour: 1850,
            price_per_day: 12500,
            image_url: "/src/assets/images/equip_combine_harvester_1796303239072.webp",
            is_available: true,
          },
        ],
      })
    );

    const onSelectEquipment = vi.fn();
    const { container } = render(
      <FarmVoiceAssistant defaultDistrict="Thanjavur" onSelectEquipment={onSelectEquipment} />
    );

    fireEvent.click(screen.getByText("எனக்கு நெல் அறுவடைக்கு இயந்திரம் வேண்டும்"));

    await waitFor(() =>
      expect(
        screen.getByText(/தஞ்சாவூர் பகுதிக்கு அருகில் நெல் அறுவடை இயந்திரம் தயாராக உள்ளது/)
      ).toBeInTheDocument()
    );
    expect(screen.getByText("Kubota DC-70G Track Combine Harvester")).toBeInTheDocument();
    await expectNoAxeViolations(container);

    fireEvent.click(screen.getByRole("button", { name: /முன்பதிவு/ }));
    expect(onSelectEquipment).toHaveBeenCalledWith(19);
  });

  it("switches to English and surfaces speech-unsupported notice cleanly", () => {
    render(<FarmVoiceAssistant onSelectEquipment={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "English" }));
    expect(
      screen.getByText(/Bilingual Tamil & English Agricultural Machinery Assistant/)
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Start voice input/i }));
    expect(screen.getByRole("alert")).toHaveTextContent(/Speech recognition is not supported/i);
  });

  it("plays and stops Text-to-Speech reply cleanly via Listen/Stop button", async () => {
    const speakMock = vi.fn();
    const cancelMock = vi.fn();
    (window as unknown as Record<string, unknown>).speechSynthesis = {
      speak: speakMock,
      cancel: cancelMock,
      getVoices: () => [{ lang: "en-IN", name: "Tamil Nadu English" }],
    };
    (globalThis as unknown as Record<string, unknown>).SpeechSynthesisUtterance = class {
      text: string;
      lang = "";
      rate = 1;
      voice: unknown = null;
      constructor(t: string) {
        this.text = t;
      }
    };

    vi.spyOn(globalThis, "fetch").mockReturnValue(
      jsonResponse({
        ai_mode: "fallback",
        language: "en",
        detected_district: "Coimbatore",
        reply: "Found 4 verified agricultural machines near Coimbatore.",
        booking_steps: ["Pick machine", "Select date", "Book"],
        equipment: [],
      })
    );

    render(<FarmVoiceAssistant defaultDistrict="Coimbatore" onSelectEquipment={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "English" }));
    fireEvent.change(screen.getByLabelText("Your farming equipment question"), {
      target: { value: "Need water pump in Coimbatore" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Ask" }));

    const listenBtn = await screen.findByRole("button", { name: /Listen to reply/i });
    fireEvent.click(listenBtn);
    expect(speakMock).toHaveBeenCalledTimes(1);

    const stopBtn = screen.getByRole("button", { name: /Stop audio reply/i });
    fireEvent.click(stopBtn);
    expect(cancelMock).toHaveBeenCalled();
  });
});
