export const PDF_COLORS = {
  primary: {
    dark: '#1E3B4F',
    green: '#A0E67E',
    medium: '#304D63',
    light: '#2C495F',
    white: '#FFFFFF',
  },
  text: {
    primary: '#333333',
    secondary: '#666666',
    light: '#999999',
  },
  background: {
    light: '#F8FAFB',
    card: '#FFFFFF',
    accent: 'rgba(160, 230, 126, 0.1)',
  },
  border: {
    light: '#E0E0E0',
    accent: 'rgba(160, 230, 126, 0.3)',
  },
};

export const PDF_BASE_STYLES = `
  @page {
    size: A4;
    margin: 10mm;
  }
  
  * {
    margin: 0;
    padding: 0;
    box-sizing: border-box;
  }
  
  html, body {
    height: auto;
    overflow: visible;
  }
  
  body {
    font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif;
    font-size: 9px;
    line-height: 1.4;
    color: #333333;
    background-color: #f0f0f0;
    padding: 20px;
    display: flex;
    justify-content: center;
  }
  
  .pdf-container {
    width: 210mm;
    min-height: auto;
    max-height: none;
    margin: 0 auto;
    background: #FFFFFF;
    box-shadow: 0 2px 12px rgba(0,0,0,0.1);
    overflow: hidden;
    border: 1px solid #E0E0E0;
  }
  
  .disclaimer-banner {
    background: linear-gradient(135deg, #FF6B6B 0%, #EE5A5A 100%);
    color: white;
    padding: 5px 12px;
    text-align: center;
    font-size: 7px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 1px;
  }
  
  .pdf-header {
    background: linear-gradient(135deg, #1E3B4F 0%, #304D63 100%);
    color: #FFFFFF;
    padding: 14px 20px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 16px;
  }
  
  .header-info {
    flex: 1;
    text-align: left;
    display: flex;
    align-items: center;
    gap: 12px;
  }
  
  .header-logo {
    height: 50px;
    width: auto;
    object-fit: contain;
  }
  
  .header-text {
    flex: 1;
  }
  
  .pdf-header h1 {
    font-size: 15px;
    font-weight: 600;
    margin-bottom: 3px;
    letter-spacing: 0.5px;
    text-transform: uppercase;
  }
  
  .pdf-header .subtitle {
    font-size: 12px;
    color: #A0E67E;
    font-weight: 500;
  }
  
  .pdf-header .date {
    font-size: 8px;
    opacity: 0.7;
    margin-top: 6px;
  }
  
  .pdf-header .registered-by {
    font-size: 8px;
    opacity: 0.85;
    margin-top: 2px;
    color: #A0E67E;
  }
  
  /* Header Images */
  .header-images {
    display: flex;
    gap: 6px;
    flex-shrink: 0;
    max-width: 50%;
    justify-content: flex-end;
  }
  
  .header-image {
    height: 60px;
    width: 60px;
    object-fit: cover;
    border-radius: 4px;
    border: 2px solid rgba(160, 230, 126, 0.5);
  }
  
  .header-images[data-count="1"] .header-image {
    height: 70px;
    width: 70px;
  }
  
  .header-images[data-count="2"] .header-image {
    height: 65px;
    width: 65px;
  }
  
  .header-images[data-count="3"] .header-image {
    height: 55px;
    width: 55px;
  }
  
  .header-images[data-count="4"] .header-image {
    height: 50px;
    width: 50px;
  }
  
  .pdf-content {
    padding: 10px 14px;
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 10px;
  }
  
  .pdf-section {
    border: 1px solid #E0E0E0;
    overflow: hidden;
    break-inside: avoid;
  }
  
  .pdf-section.full-width {
    grid-column: span 2;
  }
  
  .section-header {
    background: rgba(160, 230, 126, 0.1);
    padding: 6px 10px;
    border-bottom: 1px solid rgba(160, 230, 126, 0.3);
    border-left: 3px solid #A0E67E;
  }
  
  .section-header h2 {
    font-size: 9px;
    font-weight: 600;
    color: #1E3B4F;
    margin: 0;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }
  
  .section-content {
    padding: 8px 10px;
  }
  
  .data-grid {
    display: flex;
    flex-direction: column;
    gap: 1px;
  }
  
  .data-row {
    display: flex;
    justify-content: space-between;
    padding: 3px 0;
    border-bottom: 1px solid #F0F0F0;
  }
  
  .data-row:last-child {
    border-bottom: none;
  }
  
  .data-label {
    font-size: 8px;
    color: #666666;
    font-weight: 400;
  }
  
  .data-value {
    font-size: 8px;
    color: #333333;
    font-weight: 600;
    text-align: right;
    max-width: 60%;
    word-break: break-word;
  }
  
  .data-value.empty {
    color: #999999;
    font-style: italic;
    font-size: 7px;
  }
  
  .pdf-footer {
    background: #1E3B4F;
    color: #FFFFFF;
    padding: 10px 16px;
    text-align: center;
    font-size: 8px;
    display: flex;
    justify-content: center;
    align-items: center;
    gap: 6px;
  }
  
  .pdf-footer .logo-text {
    color: #A0E67E;
    font-weight: 600;
    font-size: 9px;
    text-transform: uppercase;
    letter-spacing: 1px;
  }
  
  .pdf-footer .footer-logo {
    height: 16px;
    width: auto;
    object-fit: contain;
  }
  
  .pdf-footer .separator {
    color: rgba(255,255,255,0.3);
  }
  
  /* Photos section */
  .photos-grid {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    padding: 4px 0;
  }
  
  .photo-thumbnail {
    width: 50px;
    height: 50px;
    object-fit: cover;
    border-radius: 4px;
    border: 1px solid ${PDF_COLORS.primary.green};
  }
  
  /* Utilities */
  .text-center { text-align: center; }
  .text-muted { color: ${PDF_COLORS.text.light}; }
  .font-bold { font-weight: 700; }
  
  /* Dev tools */
  .dev-toolbar {
    position: fixed;
    top: 10px;
    right: 10px;
    background: #1E3B4F;
    padding: 12px 16px;
    border-radius: 4px;
    color: white;
    font-family: Arial, sans-serif;
    font-size: 11px;
    z-index: 1000;
    box-shadow: 0 2px 8px rgba(0,0,0,0.15);
  }
  
  .dev-toolbar h3 {
    margin: 0 0 10px 0;
    font-size: 12px;
    color: #A0E67E;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }
  
  .dev-toolbar p {
    margin: 5px 0;
    opacity: 0.8;
  }
  
  @media print {
    html, body {
      height: auto;
      padding: 0;
      margin: 0;
      background: white;
    }
    .pdf-container {
      box-shadow: none;
      border: none;
      width: 100%;
      min-height: auto;
      max-height: none;
    }
    .dev-toolbar { display: none; }
  }
`;
