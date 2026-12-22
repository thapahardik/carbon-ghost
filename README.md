
CarbonGhost 
Turn your electricity bill into practical energy-saving insights.
CarbonGhost is a household electricity and carbon-awareness web application designed with Nepal in mind. It helps people understand how much electricity they use, estimate the carbon impact of that electricity, identify possible standby-energy waste, and explore simple ways to reduce unnecessary consumption — using a photo of an electricity bill instead of dedicated monitoring hardware.
Our idea: You should not need an expensive smart meter or specialist equipment to start understanding your household electricity use.

📌 The Problem We Are Solving
Most households receive an electricity bill that shows readings, units, and charges. However, the bill does not automatically explain:
- What the readings mean or how the consumed units are calculated.
- How household electricity use relates to carbon emissions.
- How much electricity may be consumed by appliances left plugged in or in standby mode.
- Which everyday actions could help reduce unnecessary consumption.
Dedicated energy-monitoring devices can provide more detailed measurements, but they add cost and may require installation. This creates a barrier for households that simply want an accessible starting point.

In Nepal, where electricity generation is predominantly hydropower-based but electricity imports and seasonal supply conditions also matter, helping households understand consumption is still useful. Lower electricity use can reduce demand and household costs; the carbon estimate should be interpreted using an appropriate grid factor rather than assuming every unit has the same emissions everywhere.
💡 Our Solution
CarbonGhost turns a regular electricity-bill photo into an interactive energy-awareness experience.

The application guides users through three main stages:
1. Snap & Extract — Upload a photo of an electricity bill. OCR attempts to read the important values and fill in the form.
2. Map Idle Loads — Estimate possible standby consumption using appliance standby-power assumptions and compare it with the household's bill usage.
3. Cut the Cord — Use an interactive simulator to explore how reducing standby use could affect estimated electricity consumption and emissions.
Users can review and correct extracted values before continuing. CarbonGhost is designed as an awareness and estimation tool, not as a replacement for a certified energy meter.
⚙️ How We Built It
1. Electricity-bill scanning and data extraction
The user uploads a clear photo of an electricity bill. The frontend enhances the image to improve readability by brightening the paper and increasing text contrast.

The scanning flow in the current JavaScript includes:
- Sending the image to the application's /api/read endpoint.
- Using the server response when the AI reading endpoint is available.
- Falling back to PaddleOCR if the server-side reading fails.
- Falling back to Tesseract OCR when the PaddleOCR result does not contain enough key bill values.
- Asking the user to check and manually correct any missing or incorrect values.
Important: OCR is not guaranteed to be correct. Users should always compare extracted values with their original bill.
2. Electricity-use calculation
CarbonGhost calculates consumed units from meter readings using:
Units used = (Present reading - Previous reading) × Meter multiplier
If the bill already provides the units, the user can enter those directly. The application also checks whether the entered units agree with the meter-reading difference and warns the user when they do not.
3. Carbon estimation
The bill workflow currently uses this configured estimate:
Estimated CO₂e (kg) = Electricity used (kWh) × 0.041
The 0.041 kg CO₂e/kWh value is described in the application as an approximate Nepal grid-average factor for 2022. Emission factors vary by source, year, and methodology, so this value should be treated as a project assumption that needs to be documented and reviewed before formal use.
4. Standby-energy estimation
The standby-load workflow uses appliance standby-power assumptions to estimate energy that may be consumed while devices are idle.
Standby energy (kWh/month)
= Standby power (W) × Idle hours per day × 30 ÷ 1000
The estimate is compared with the household's total electricity use. Users can then experiment with switching off or unplugging selected appliances in the simulator.

These are estimates based on typical appliance assumptions. Actual standby consumption depends on the appliance model, age, settings, and usage. A plug-in power meter is needed to measure a device's real consumption.
5. Bill history and user feedback
The current frontend keeps a history of recent bill entries in browser storage. When the app is run with its server.py backend, the bill details can also be sent to /api/save for local database storage. The supplied interface indicates that the bill values are saved, not the uploaded photo.

The interface also provides:
- A sample bill for trying the workflow.
- Editable bill fields.
- A bill-history view and clear-history option.
- A comparison with the previous saved bill.
- Estimated daily use and average cost per unit.
🌍 What Is the Application Used For?
CarbonGhost can be used by:
- Households — Understand electricity bills and track changes in monthly consumption.
- Students and educators — Explore electricity use, standby power, and carbon-footprint estimation.
- Climate-awareness projects — Demonstrate how small household actions can add up when adopted by many homes.
- Community initiatives — Present an accessible starting point for conversations about energy efficiency.
Main application features
Feature	What it does
Electricity-bill OCR	Reads key values from an uploaded bill photo
Manual correction	Lets users verify and edit extracted values
Unit calculator	Calculates consumption from meter readings and multiplier
Carbon estimate	Converts electricity use into an estimated CO₂e value
Bill history	Helps users compare recent electricity bills
Standby-load estimate	Estimates possible electricity use from idle appliances
Unplug simulator	Demonstrates potential savings from reducing standby use
Community impact estimate	Illustrates possible combined savings across many homes
Energy-saving guidance	Shares practical household electricity-saving suggestions
🧮 Key Assumptions and Limitations
CarbonGhost aims to be transparent about the difference between measured information and estimates.
- OCR output can be wrong. Always verify the extracted values against the original bill.
- Standby use is estimated. Appliance wattages are assumptions unless measured with a suitable meter.
- Carbon output is an estimate. The result depends on the selected electricity-grid emission factor and its year and methodology.
- The supplied files show more than one carbon-factor context. The bill workflow uses 0.041 kg CO₂e/kWh, while the carbon-impact page displays a global baseline of 0.40 kg CO₂/kWh. These represent different assumptions and should be clearly labelled and made consistent with the selected grid before presenting results.
- The community-scale figures are scenarios. They depend on the number of households, adoption rate, and assumed reduction in standby consumption; they are not measured real-world savings.
- The estimate does not cover a complete household footprint. The supplied About page notes that LPG, firewood, and transport are outside the electricity-bill estimate.
📚 Data Sources and Further Reading
These sources can support the project's background research and help the team validate its assumptions. Check the publication year, geographic coverage, units, and methodology before using any value in the application.
1. Government of Nepal — Water and Energy Commission Secretariat (WECS), Electricity Demand Creation in Different Sectors
   Useful for Nepal's electricity-sector context, generation, supply, and imports.
   https://www.wecs.gov.np/storage/listies/March2024/electricity-demand-creation-in-different-sectors.pdf
2. Government of Nepal — Energy Sector Synopsis Report 2023
   Provides an overview of Nepal's electricity system, including hydropower and imports during periods when domestic generation does not meet demand.
   https://giwmscdntwo.gov.np/media/pdf_upload/Energy%20Sector%20Synopsis%20Report%2C%202023_tup7tp0.pdf
3. Our World in Data — Energy Data (Ember)
   A useful source for country-level electricity generation and carbon-intensity data. Check the dataset's definition and year when selecting a grid factor.
   https://github.com/owid/energy-data
4. Lawrence Berkeley National Laboratory — Standby Power FAQs
   Explains standby power, why appliances consume electricity while idle, and why measurements vary by device.
   https://standby.lbl.gov/frequently-asked-questions
5. International Energy Agency — Things That Go Blip in the Night: Standby Power and How to Limit it
   Background research on standby electricity consumption and ways to reduce it.
   https://www.iea.org/reports/things-that-go-blip-in-the-night
6. Nepal Electricity Authority — Annual Reports
   A primary reference for Nepal's electricity generation, sales, imports, exports, and system information.
   https://www.nea.org.np/
Note about the Nepal emission factor
The application currently documents 0.041 kg CO₂e/kWh as its approximate Nepal 2022 factor. Other datasets may publish different values because of different boundaries and calculation methods. For example, the Ember/Our World in Data series reports a different 2022 generation-intensity figure. Do not silently replace one factor with another: choose a documented source and methodology, record the year, and update the interface and calculations together.
🤖 AI and Development Assistance
CarbonGhost uses OCR/AI-assisted extraction as part of its bill-scanning workflow. The supplied frontend code calls an /api/read endpoint and includes PaddleOCR and Tesseract OCR fallbacks.

Conversational AI assistants may also be useful during development for brainstorming, explaining code, drafting documentation, and reviewing ideas. List only the assistants your team actually used:
- ChatGPT (OpenAI): [Describe how your team used it.]
- Google Gemini: [Include only if used; describe its contribution.]
- Claude: [Include only if used; describe its contribution.]
- Other: [Tool name and contribution.]
The conversational assistants listed above are development-support tools unless your team separately builds and integrates a chatbot into the application. The supplied files do not establish that a user-facing chatbot is currently integrated into CarbonGhost.

🛠️ Technology
Based on the supplied project files, the visible implementation includes:
- HTML for the application pages and interface.
- JavaScript for bill calculations, form updates, image processing, OCR orchestration, and browser-side history.
- Canvas-based image enhancement using the browser's image APIs.
- PaddleOCR and Tesseract OCR as scanning fallback options.
- A server-side /api/read endpoint for the primary bill-reading flow.
- A /api/save endpoint and local database flow when run with server.py.
- JSON configuration for electricity-grid factors.
Add or correct the full stack here:
[Backend framework] · [Database] · [CSS/UI framework] · [Hosting/deployment] · [Other libraries]
🚀 Getting Started
The supplied files reference a server.py backend and the /api/read and /api/save endpoints. The complete setup instructions, dependencies, and backend source were not included in the files reviewed for this README, so add the exact commands for your repository before publishing.

Suggested structure (adjust to match the actual repository):
CarbonGhost/
├── about.html
├── bill-details.html
├── carbon-impact.html
├── how-it-works.html
├── bill.js
├── data.json
├── server.py                 # if included in your repository
├── [other frontend assets]
└── README.md
Setup instructions — complete before publishing
# 1. Clone the repository
git clone [YOUR_REPOSITORY_URL]

# 2. Open the project folder
cd [YOUR_PROJECT_FOLDER]

# 3. Install dependencies
[ADD YOUR ACTUAL INSTALL COMMAND]

# 4. Start the application
[ADD YOUR ACTUAL RUN COMMAND]
Then open the local URL printed by your server.
👥 Our Team
Add your team information here.
Role	Team member	Contribution
Product & Climate Lead	[Name]	Energy modelling, research, and project strategy
AI & Vision Engineer	[Name]	OCR, bill extraction, and data processing
Frontend & Design	[Name]	User interface, interaction, and visual design
[Additional role]	[Name]	[Contribution]
Team / Contact Details
- Team name: [Enter team name]
- Institution / School: [Enter institution]
- Hackathon: [Enter event name]
- Contact email: [Enter team email]
- GitHub organization / profile: [Add link]
- Project demo: [Add demo link]
- Presentation: [Add link]
🔮 Future Improvements
- Improve OCR accuracy for different NEA bill layouts and image qualities.
- Add a clear confidence indicator for extracted values.
- Support more bill formats and languages.
- Review and document grid-emission factors by year and source.
- Make the grid-factor selection consistent across the bill and impact pages.
- Allow users to enter or measure appliance-specific standby wattage.
- Add charts for longer-term bill and consumption trends.
- Add privacy controls and clear data-retention options.
- Consider an in-app educational chatbot, if the team decides to build one.
