"! <p class="shorttext" lang="EN">Order discount</p>
CLASS zcl_discount DEFINITION
  PUBLIC FINAL
  CREATE PUBLIC.

  PUBLIC SECTION.
    "! Returns the discount an order earns.
    "!
    "! @parameter amount | Order amount in whole currency units.
    "! @parameter result | Discount in percent.
    METHODS percent
      IMPORTING amount        TYPE i
      RETURNING VALUE(result) TYPE i.
ENDCLASS.


CLASS zcl_discount IMPLEMENTATION.
  METHOD percent.
    " amount >= 1000 earns 20 percent, amount >= 100 earns 10 percent
    IF amount >= 1000.
      result = 20.
    ELSEIF amount  >= 100.
      result = 10.
    ENDIF.
  ENDMETHOD.
ENDCLASS.
