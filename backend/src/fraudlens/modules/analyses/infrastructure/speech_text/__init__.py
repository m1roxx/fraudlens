"""The analyser ``text``: recording -> speech recognition -> text classifier -> risk after every utterance.

``analyzer`` runs the models outside the event loop, ``pipeline`` is the method itself, ``audio``
decodes the file, ``sides`` tells the speakers apart, ``utterances`` cuts the speech, ``gigaam``
recognises it and ``text_risk`` estimates the risk. The API imports ``analyzer`` alone, so it runs
without the packages of the ``speech`` extra.
"""
