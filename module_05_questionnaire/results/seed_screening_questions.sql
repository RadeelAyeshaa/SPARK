-- SPARK: replace questions with the 10 Q-CHAT-10 items the model was trained on.
-- Run in Supabase > SQL Editor. Old questions are deactivated (not deleted).
-- Option order matters: position 0..4 = score 0..4 used by the model.

alter table screening_questions add column if not exists feature_key text;
alter table screening_questions add column if not exists factor_label text;

update screening_questions set is_active = false;

insert into screening_questions (question_number, question_text, category, options, feature_key, factor_label, is_active) values (1, 'Does your child look at you when you call his/her name?', 'social', '["Always", "Usually", "Sometimes", "Rarely", "Never"]'::jsonb, 'qchat1recode', 'Responds less to name', true);
insert into screening_questions (question_number, question_text, category, options, feature_key, factor_label, is_active) values (2, 'How easy is it for you to get eye contact with your child?', 'social', '["Very easy", "Quite easy", "Quite difficult", "Very difficult", "Impossible"]'::jsonb, 'qchat2recode', 'Limited eye contact', true);
insert into screening_questions (question_number, question_text, category, options, feature_key, factor_label, is_active) values (3, 'Does your child point to ASK for something he/she wants (e.g. a toy that is out of reach)?', 'communication', '["Many times a day", "A few times a day", "A few times a week", "Less than once a week", "Never"]'::jsonb, 'qchat5recode', 'Rarely points to ask for things', true);
insert into screening_questions (question_number, question_text, category, options, feature_key, factor_label, is_active) values (4, 'Does your child point just to SHOW you something interesting (e.g. a dog or an aeroplane), not because he/she wants it?', 'communication', '["Many times a day", "A few times a day", "A few times a week", "Less than once a week", "Never"]'::jsonb, 'qchat6recode', 'Rarely points to share interest', true);
insert into screening_questions (question_number, question_text, category, options, feature_key, factor_label, is_active) values (5, 'Does your child pretend play (e.g. care for dolls, talk on a toy phone)?', 'behaviour', '["Many times a day", "A few times a day", "A few times a week", "Less than once a week", "Never"]'::jsonb, 'qchat9recode', 'Little pretend play', true);
insert into screening_questions (question_number, question_text, category, options, feature_key, factor_label, is_active) values (6, 'Does your child follow where you are looking?', 'social', '["Many times a day", "A few times a day", "A few times a week", "Less than once a week", "Never"]'::jsonb, 'qchat10recode', 'Rarely follows your gaze', true);
insert into screening_questions (question_number, question_text, category, options, feature_key, factor_label, is_active) values (7, 'If you or someone in the family is visibly upset, does your child try to comfort them (e.g. hugging, stroking hair)?', 'social', '["Always", "Usually", "Sometimes", "Rarely", "Never"]'::jsonb, 'qchat15recode', 'Rarely tries to comfort others', true);
insert into screening_questions (question_number, question_text, category, options, feature_key, factor_label, is_active) values (8, 'How would you describe your child''s first words?', 'communication', '["Very typical", "Quite typical", "Slightly unusual", "Very unusual", "My child does not speak yet"]'::jsonb, 'qchat17recode', 'Unusual first words', true);
insert into screening_questions (question_number, question_text, category, options, feature_key, factor_label, is_active) values (9, 'Does your child use simple gestures (e.g. waving goodbye)?', 'communication', '["Many times a day", "A few times a day", "A few times a week", "Less than once a week", "Never"]'::jsonb, 'qchat19recode', 'Uses few gestures', true);
insert into screening_questions (question_number, question_text, category, options, feature_key, factor_label, is_active) values (10, 'Does your child stare at nothing with no apparent purpose?', 'behaviour', '["Never", "Less than once a week", "A few times a week", "A few times a day", "Many times a day"]'::jsonb, 'qchat25recode', 'Stares at nothing', true);

-- Check:
select question_number, feature_key, category, question_text from screening_questions where is_active order by question_number;
