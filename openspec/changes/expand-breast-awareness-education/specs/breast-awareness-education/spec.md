## ADDED Requirements

### Requirement: Nine evidence-bounded education topics
The system SHALL provide exactly nine daily breast-awareness education topics covering daily changes, self-observation, screening and symptom evaluation, lumps and fibroadenoma, dense breasts and imaging, when to seek consultation, consultation preparation, modifiable risk reduction, and risk factors and genetics.

#### Scenario: User opens the education library
- **WHEN** the daily breast-awareness page loads successfully
- **THEN** the system presents all nine approved topics without diagnosing the user or assigning a personal risk level

### Requirement: Layered article structure
Every education topic MUST provide a short summary, one-minute key points, detailed titled sections, practical non-diagnostic actions, doctor discussion questions, at least one authoritative public source, a complete disclaimer, and one accessible local illustration.

#### Scenario: User expands a topic
- **WHEN** the user opens an education card
- **THEN** the system displays the layered content, source institution, source title and year, disclaimer, illustration, alternative text and illustration caption in a readable order

### Requirement: Self-observation boundaries
The self-observation topic SHALL explain what changes to observe and a calm, systematic look-and-feel method while stating that breast awareness and self-examination do not replace screening, clinical examination, imaging or diagnosis.

#### Scenario: User reads self-observation guidance
- **WHEN** the self-observation article is expanded
- **THEN** the system describes visual changes, nipple or skin changes, a systematic finger-pad palpation area including the upper chest and armpit, and how to record new persistent changes without promising that self-checking finds or rules out cancer

### Requirement: Dense-breast and ultrasound context
The screening content MUST explain that breast density is determined from mammography rather than touch, SHALL discuss dense breasts in an Asian population context without assigning density by ethnicity, and SHALL explain that ultrasound quality depends on equipment, standardized scanning, operator technique and interpreting experience.

#### Scenario: User reads screening information
- **WHEN** the user opens the screening or imaging article
- **THEN** the system explains complementary examination roles, possible recall and false-positive trade-offs, and the value of prior-image comparison and clinician discussion without prescribing a universal modality or frequency

### Requirement: Evidence-bounded lifestyle and diet content
The modifiable-risk topic SHALL discuss alcohol, body weight, physical activity, overall diet and routine using evidence-bounded language. It MUST state that ordinary soy foods and soy milk do not need routine avoidance for breast-cancer prevention, MUST NOT claim that any food suppresses estrogen or prevents cancer, and SHALL distinguish ordinary foods from concentrated supplements whose composition and interactions may be uncertain.

#### Scenario: User reads food and supplement guidance
- **WHEN** the user expands the modifiable-risk article
- **THEN** the system avoids food fear lists, describes vegetables and fruit as part of a balanced dietary pattern rather than treatment, and advises discussing concentrated royal jelly, ginseng, deer antler or similar supplements with a clinician or pharmacist when relevant

### Requirement: Balanced hereditary and medical decision content
The risk-and-genetics topic SHALL explain family history, BRCA and other pathogenic variants, dense breasts, hormonal exposure, risk-reducing surgery and oral contraceptives in a balanced decision-support format. It MUST state that family history does not guarantee inherited disease, surgery is irreversible and does not reduce risk to zero, and contraceptive decisions require balancing benefits and risks rather than self-directed discontinuation.

#### Scenario: User reads hereditary risk information
- **WHEN** the user expands the risk-and-genetics article
- **THEN** the system directs genetic-testing and risk-reducing-surgery questions toward professional assessment and presents oral-contraceptive benefits and risks without telling the user to start or stop medication

### Requirement: Source and safety validation
The content package MUST resolve every source identifier to an HTTPS authoritative public source and MUST reject prohibited diagnostic, guaranteed-prevention, fixed-screening-frequency and guilt-inducing claims through automated tests.

#### Scenario: Release verification scans the content
- **WHEN** the content and static verification tests run
- **THEN** all source identifiers resolve, all nine illustrations exist in the breast-awareness subpackage, and prohibited claims are absent
